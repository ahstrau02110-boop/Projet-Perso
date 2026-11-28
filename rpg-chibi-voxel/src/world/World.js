import * as THREE from 'three';
import { createGenerator, CX, CY, CZ, SEA, ISLAND } from './generator.js';
import { BLOCK_COLORS } from './blocks.js';
import { B, isSolid, blocksCamera, isDecor } from './blocks.js';
import { sampleHF } from './lowpolyMesher.js';
import { Decor } from './Decor.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toonGradient, patchToon } from '../core/ToonMaterials.js';

const key = (cx, cz) => `${cx},${cz}`;

/*
  Gestion du monde infini : chargement des chunks en spirale autour du joueur
  (génération + maillage dans un pool de Web Workers), déchargement au-delà de la
  distance de vue, accès aux blocs pour les collisions et le raycast.
*/
export class World {
  /*
    opts.island = true : île de taille fixe (8x8 chunks) entièrement chargée en mémoire,
    sans déchargement ; les bords hors île sont des murs invisibles (chunks non chargés = pleins).
  */
  constructor(scene, seed, viewDistance = 6, opts = {}) {
    this.scene = scene;
    this.seed = seed;
    this.genOpts = opts.island ? { island: true, biome: opts.biome } : {};
    this.gen = createGenerator(seed, this.genOpts); // copie locale pour biome / spawn
    this.bounded = !!opts.island;
    // Rendu : 'lowpoly' (défaut) ou 'voxel' (?voxel dans l'URL)
    this.style = opts.style || 'lowpoly';
    this.lowpoly = this.style === 'lowpoly';
    if (this.lowpoly) this.decor = new Decor(scene, this.gen.island?.biome ?? 0, seed);
    this.total = this.bounded ? ISLAND.chunks * ISLAND.chunks : Infinity;
    this.viewDistance = viewDistance;
    this.chunks = new Map(); // key -> { cx, cz, blocks, solid, water }
    this.pending = new Set();
    this.uploads = []; // résultats en attente d'upload GPU
    this.center = null;

    this.solidMat = patchToon(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() }));
    this.waterMat = patchToon(new THREE.MeshToonMaterial({
      vertexColors: true, gradientMap: toonGradient(), transparent: true, opacity: 0.6, depthWrite: true, // écrit la profondeur : pas de contours sous l'eau
    }));

    const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
    this.workers = [];
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('../workers/chunkWorker.js', import.meta.url), { type: 'module' });
      w.busy = 0;
      w.onmessage = (e) => { w.busy--; this._onChunk(e.data); };
      w.onerror = (e) => console.error('Erreur worker chunk', e.message);
      this.workers.push(w);
    }
  }

  setViewDistance(d) {
    this.viewDistance = d;
    this.center = null; // force la réévaluation
  }

  get ready() { return this.chunks.size >= this.total; }
  get progress() { return this.bounded ? this.chunks.size / this.total : 1; }

  update(pos) {
    const pcx = Math.floor(pos.x / CX), pcz = Math.floor(pos.z / CZ);
    if (this.bounded && !this.center) {
      // Île : on demande tous les chunks une fois, du plus proche au plus lointain
      this.center = [pcx, pcz];
      const all = [];
      for (let cz = 0; cz < ISLAND.chunks; cz++)
        for (let cx = 0; cx < ISLAND.chunks; cx++) all.push([cx, cz, (cx - pcx) ** 2 + (cz - pcz) ** 2]);
      this.queue = all.sort((a, b) => a[2] - b[2]);
      this._buildOcean();
    }
    if (this.bounded) return this._pump();
    const r = this.viewDistance;
    if (!this.center || this.center[0] !== pcx || this.center[1] !== pcz) {
      this.center = [pcx, pcz];
      // Liste des chunks voulus, triés du plus proche au plus lointain
      const wanted = [];
      for (let dz = -r; dz <= r; dz++)
        for (let dx = -r; dx <= r; dx++) {
          const d2 = dx * dx + dz * dz;
          if (d2 <= r * r + r) wanted.push([pcx + dx, pcz + dz, d2]);
        }
      wanted.sort((a, b) => a[2] - b[2]);
      this.queue = wanted.filter(([cx, cz]) => !this.chunks.has(key(cx, cz)) && !this.pending.has(key(cx, cz)));
      // Déchargement avec une marge (hystérésis) pour éviter le va-et-vient
      const lim = (r + 1.5) * (r + 1.5);
      for (const [k, c] of this.chunks) {
        const dx = c.cx - pcx, dz = c.cz - pcz;
        if (dx * dx + dz * dz > lim) this._unload(k, c);
      }
    }
    this._pump();
  }

  _pump() {
    // Envoi aux workers (2 tâches max par worker)
    while (this.queue?.length) {
      const w = this.workers.reduce((a, b) => (a.busy <= b.busy ? a : b));
      if (w.busy >= 2) break;
      const [cx, cz] = this.queue.shift();
      const k = key(cx, cz);
      if (this.chunks.has(k) || this.pending.has(k)) continue;
      this.pending.add(k);
      w.busy++;
      w.postMessage({ seed: this.seed, cx, cz, opts: this.genOpts, style: this.style });
    }
    // Upload GPU limité par frame pour lisser les pics
    for (let i = 0; i < 3 && this.uploads.length; i++) this._build(this.uploads.shift());
  }

  _onChunk(data) {
    const k = key(data.cx, data.cz);
    if (!this.pending.has(k)) return; // annulé entre-temps
    this.pending.delete(k);
    if (this.center && !this.bounded) {
      const dx = data.cx - this.center[0], dz = data.cz - this.center[1];
      const r = this.viewDistance + 1.5;
      if (dx * dx + dz * dz > r * r) return;
    }
    this.uploads.push(data);
  }

  _build({ cx, cz, blocks, mesh, decor }) {
    const c = { cx, cz, blocks, solid: null, water: null, hf: mesh.hf || null };
    if (this.decor) {
      for (const o of decor) this.decor.add(o);
      // Toute l'île est chargée : on construit le décor instancié en une fois
      if (this.chunks.size + 1 >= this.total) queueMicrotask(() => this.decor.build());
    }
    c.solid = this._makeMesh(mesh.solid, this.solidMat, true);
    c.water = this._makeMesh(mesh.water, this.waterMat, false);
    this.chunks.set(key(cx, cz), c);
    if (this.bounded && this.chunks.size >= this.total) this._mergeIsland();
  }

  /*
    Optimisation : une fois l'île complète, les 64 chunks sont fusionnés par blocs de 2x2
    (terrain et eau) : ~130 appels de dessin deviennent ~25, tout en gardant
    un découpage pour l'élimination hors champ.
  */
  _mergeIsland() {
    // Groupes de 2x2 chunks (32 m) : bon compromis appels de dessin / élimination (ombres comprises)
    const G = 2, n = ISLAND.chunks / G;
    for (const kind of ['solid', 'water']) {
      const groups = Array.from({ length: n * n }, () => []);
      for (const c of this.chunks.values()) {
        const m = c[kind];
        if (!m) continue;
        groups[Math.floor(c.cx / G) + Math.floor(c.cz / G) * n].push(m);
      }
      for (const list of groups) {
        if (!list.length) continue;
        const merged = mergeGeometries(list.map((m) => m.geometry), false);
        if (!merged) continue;
        merged.computeBoundingSphere();
        const mesh = new THREE.Mesh(merged, list[0].material);
        mesh.matrixAutoUpdate = false;
        mesh.castShadow = mesh.receiveShadow = kind === 'solid';
        if (kind === 'water') mesh.renderOrder = 1;
        this.scene.add(mesh);
        for (const m of list) { this.scene.remove(m); m.geometry.dispose(); }
        (this.merged ||= []).push(mesh);
      }
      for (const c of this.chunks.values()) c[kind] = null;
    }
  }

  // Océan autour de l'île : 4 grands plans d'eau + fond sableux, hors des chunks
  _buildOcean() {
    const y = SEA + 1 - 0.14, size = ISLAND.size, far = 320;
    const water = patchToon(new THREE.MeshToonMaterial({
      color: BLOCK_COLORS[6][0], gradientMap: toonGradient(), transparent: true, opacity: 0.6,
    }));
    const sand = patchToon(new THREE.MeshToonMaterial({ color: BLOCK_COLORS[4][0], gradientMap: toonGradient() }));
    const g = new THREE.Group();
    const rects = [
      [-far, -far, far * 2 + size, far], [-far, size, far * 2 + size, far],
      [-far, 0, far, size], [size, 0, far, size],
    ];
    for (const [x, z, w, d] of rects) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), water);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x + w / 2, y, z + d / 2);
      m.renderOrder = 1;
      const bed = new THREE.Mesh(m.geometry, sand);
      bed.rotation.x = -Math.PI / 2;
      bed.position.set(x + w / 2, SEA - 5, z + d / 2);
      g.add(m, bed);
    }
    this.scene.add(g);
    this.ocean = g;
  }

  _makeMesh(part, mat, shadows) {
    if (!part.position.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(part.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(part.normal, 3, part.normal instanceof Int8Array));
    g.setAttribute('color', new THREE.BufferAttribute(part.color, 3));
    if (part.index) g.setIndex(new THREE.BufferAttribute(part.index, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    const m = new THREE.Mesh(g, mat);
    m.matrixAutoUpdate = false;
    m.castShadow = m.receiveShadow = shadows;
    if (!shadows) m.renderOrder = 1;
    this.scene.add(m);
    return m;
  }

  _unload(k, c) {
    for (const m of [c.solid, c.water]) {
      if (!m) continue;
      this.scene.remove(m);
      m.geometry.dispose();
    }
    this.chunks.delete(k);
  }

  isLoaded(x, z) {
    return this.chunks.has(key(Math.floor(x / CX), Math.floor(z / CZ)));
  }

  // Bloc aux coordonnées monde ; undefined si le chunk n'est pas chargé
  getBlock(x, y, z) {
    if (y < 0) return B.STONE;
    if (y >= CY) return B.AIR;
    const cx = Math.floor(x / CX), cz = Math.floor(z / CZ);
    const c = this.chunks.get(key(cx, cz));
    if (!c) return undefined;
    const lx = x - cx * CX, lz = z - cz * CZ;
    return c.blocks[lx + lz * CX + y * CX * CZ];
  }

  // Pour les collisions : un chunk non chargé est considéré plein (on ne tombe pas dans le vide).
  // En low-poly, seul le décor est solide : le sol est donné par groundHeight().
  isSolidAt(x, y, z) {
    const b = this.getBlock(x, y, z);
    if (b === undefined) return true;
    return this.lowpoly ? isDecor(b) : isSolid(b);
  }

  // Hauteur du relief low-poly en (x, z) ; -Infinity hors des chunks chargés
  groundHeight(x, z) {
    const cx = Math.floor(x / CX), cz = Math.floor(z / CZ);
    const c = this.chunks.get(key(cx, cz));
    if (!c?.hf) return -Infinity;
    return sampleHF(c.hf, x - cx * CX, z - cz * CZ);
  }

  // Le rayon traverse-t-il le relief ? (marche par pas de 0,25 m) → distance ou maxDist
  groundRaycast(origin, dir, maxDist) {
    for (let t = 0; t <= maxDist; t += 0.25) {
      const x = origin.x + dir.x * t, y = origin.y + dir.y * t, z = origin.z + dir.z * t;
      if (y < this.groundHeight(x, z)) return Math.max(0, t - 0.25);
    }
    return maxDist;
  }

  // Hauteur du sol (premier bloc solide en partant du haut)
  surfaceY(x, z) {
    if (this.lowpoly) { const h = this.groundHeight(x + 0.5, z + 0.5); if (h > -Infinity) return h; }
    for (let y = CY - 1; y >= 0; y--) {
      const b = this.getBlock(x, y, z);
      if (b !== undefined && isSolid(b)) return y + 1;
    }
    return SEA + 1;
  }

  biomeAt(x, z) { return this.gen.column(Math.floor(x), Math.floor(z)).biome; }

  // Point d'apparition : terre ferme la plus proche de l'origine (spirale sur le générateur)
  findSpawn() {
    for (let r = 0; r < 400; r += 4) {
      const steps = Math.max(1, Math.floor((2 * Math.PI * r) / 4));
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r);
        const { h } = this.gen.column(x, z);
        if (h > SEA + 1) return new THREE.Vector3(x + 0.5, h + 1, z + 0.5);
      }
    }
    return new THREE.Vector3(0.5, CY - 2, 0.5);
  }

  /*
    Raycast DDA voxel (Amanatides & Woo) : distance jusqu'au premier bloc solide,
    ou maxDist. Utilisé pour empêcher la caméra de traverser le terrain.
  */
  raycast(origin, dir, maxDist, test = isSolid) {
    let x = Math.floor(origin.x), y = Math.floor(origin.y), z = Math.floor(origin.z);
    const sx = Math.sign(dir.x), sy = Math.sign(dir.y), sz = Math.sign(dir.z);
    const tdx = sx ? Math.abs(1 / dir.x) : Infinity;
    const tdy = sy ? Math.abs(1 / dir.y) : Infinity;
    const tdz = sz ? Math.abs(1 / dir.z) : Infinity;
    let tx = sx ? ((sx > 0 ? x + 1 - origin.x : origin.x - x) * tdx) : Infinity;
    let ty = sy ? ((sy > 0 ? y + 1 - origin.y : origin.y - y) * tdy) : Infinity;
    let tz = sz ? ((sz > 0 ? z + 1 - origin.z : origin.z - z) * tdz) : Infinity;
    let t = 0;
    while (t <= maxDist) {
      const b = this.getBlock(x, y, z);
      if (b !== undefined && test(b)) return t;
      if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; }
      else if (ty < tz) { y += sy; t = ty; ty += tdy; }
      else { z += sz; t = tz; tz += tdz; }
    }
    return maxDist;
  }

  cameraRaycast(origin, dir, maxDist) {
    if (this.lowpoly) return Math.min(this.groundRaycast(origin, dir, maxDist), this.raycast(origin, dir, maxDist, (b) => b === B.ROCK || b === B.PILLAR));
    return this.raycast(origin, dir, maxDist, blocksCamera);
  }
  // Visée / projectiles : relief + décor en low-poly, voxels sinon
  shotRaycast(origin, dir, maxDist) {
    if (!this.lowpoly) return this.raycast(origin, dir, maxDist, isSolid);
    return Math.min(this.groundRaycast(origin, dir, maxDist), this.raycast(origin, dir, maxDist, isDecor));
  }

  get stats() {
    let tris = 0;
    for (const m of [...[...this.chunks.values()].flatMap((c) => [c.solid, c.water]), ...(this.merged || [])]) if (m) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
    return { chunks: this.chunks.size, pending: this.pending.size + (this.queue?.length || 0), tris };
  }
}
