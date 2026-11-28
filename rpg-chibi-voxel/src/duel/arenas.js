import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { patchToon, toonGradient } from '../core/ToonMaterials.js';

/*
  Arènes de duel, entièrement construites en code (formes simples, cel-shading).
  Chaque arène : ciel, brouillard, soleil, lumière ambiante, étalonnage (look), météo,
  et build(ctx) qui pose le sol et le décor dans ctx.group.
  Les objets répétés sont instanciés ou fusionnés par couleur (peu d'appels de dessin).
*/
export const WIND = { value: 0 }; // temps partagé pour l'animation du vent

const mats = new Map();
// Matériau toon partagé ; wind = ondulation au vent (bambous, herbes, feuillages)
function mat(color, { wind = false, vc = false, side } = {}) {
  const key = `${color}|${wind}|${vc}|${side}`;
  if (mats.has(key)) return mats.get(key);
  const m = patchToon(new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), vertexColors: vc, ...(side !== undefined ? { side } : {}) }));
  if (wind) {
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh) => {
      prev(sh);
      sh.uniforms.uTime = WIND;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <project_vertex>', `
        vec4 mvPosition = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
          float hh = max(0.0, mvPosition.y - instanceMatrix[3].y);
          float sw = sin(uTime * 1.5 + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.45) * 0.012 * hh * hh;
          mvPosition.x += sw; mvPosition.z += sw * 0.6;
        #endif
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`);
    };
    m.customProgramCacheKey = () => 'toon-wind-v1';
  }
  m.userData.shared = true;
  mats.set(key, m);
  return m;
}
// Lumière émissive (lanternes) : couleur > 1 pour déclencher le halo
function glow(color, k = 2.6) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) });
  m.userData.shared = false;
  return m;
}

const flat = (g) => { const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); return n; };

// Fusionne des pièces { geo, color, m (matrice) } en un mesh par couleur
function merged(group, parts, opts = {}) {
  const by = new Map();
  for (const p of parts) {
    const g = flat(p.geo.clone()).applyMatrix4(p.m);
    for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
    if (!by.has(p.color)) by.set(p.color, []);
    by.get(p.color).push(g);
  }
  for (const [color, list] of by) {
    const mesh = new THREE.Mesh(mergeGeometries(list), mat(color, opts));
    mesh.castShadow = opts.shadow !== false; mesh.receiveShadow = true;
    group.add(mesh);
  }
}
const M = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

// Instances d'une même géométrie (arbres, bambous, herbes)
function inst(group, geo, color, list, opts = {}) {
  if (!list.length) return;
  const im = new THREE.InstancedMesh(flat(geo), mat(color, opts), list.length);
  list.forEach((m, i) => im.setMatrixAt(i, m));
  im.castShadow = opts.shadow !== false; im.receiveShadow = true;
  im.computeBoundingSphere();
  group.add(im);
  return im;
}

// ---------- Sols ----------
function groundDisc(group, color, r = 140, y = -0.02) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2), mat(color));
  m.position.y = y; m.receiveShadow = true;
  group.add(m);
}
// Parquet de planches dans un disque (couleurs alternées)
function planks(group, R, cols, rand) {
  const parts = [];
  for (let x = -R; x < R; x += 0.42) {
    let z = -R + rand() * 2;
    while (z < R) {
      const len = 1.6 + rand() * 1.6;
      const cz = z + len / 2;
      if (Math.hypot(x + 0.21, cz) < R + 0.2) parts.push({ geo: BOX, color: cols[Math.floor(rand() * cols.length)], m: M(x + 0.21, 0.02, cz, 0, 0.4, 0.06, len - 0.04) });
      z += len;
    }
  }
  merged(group, parts, { shadow: false });
}
// Dallage de pierre
function tiles(group, R, cols, rand, size = 1.2) {
  const parts = [];
  for (let x = -R; x < R; x += size) for (let z = -R; z < R; z += size) {
    if (Math.hypot(x + size / 2, z + size / 2) > R) continue;
    parts.push({ geo: BOX, color: cols[Math.floor(rand() * cols.length)], m: M(x + size / 2, 0.03 + rand() * 0.02, z + size / 2, (rand() - 0.5) * 0.05, size - 0.08, 0.08, size - 0.08) });
  }
  merged(group, parts, { shadow: false });
}
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = (r1, r2, seg = 8) => new THREE.CylinderGeometry(r1, r2, 1, seg).translate(0, 0.5, 0);

// ---------- Décor ----------
function mountains(group, color, rand, n = 14, r0 = 85) {
  const parts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand() * 0.3, d = r0 + 15 + rand() * 50, h = 14 + rand() * 26;
    parts.push({ geo: CONE, color, m: M(Math.cos(a) * d, -2, Math.sin(a) * d, rand() * 6, 18 + rand() * 20, h, 18 + rand() * 20) });
  }
  merged(group, parts, { shadow: false });
}
const CONE = new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0);
const ICO = new THREE.IcosahedronGeometry(1, 0);

function lantern(parts, glows, x, z, s = 1, stone = '#a7a2b0') {
  parts.push({ geo: CYL(0.35, 0.45), color: stone, m: M(x, 0, z, 0, s, 0.25 * s, s) });
  parts.push({ geo: CYL(0.12, 0.12), color: stone, m: M(x, 0.25 * s, z, 0, s, 0.8 * s, s) });
  parts.push({ geo: BOX, color: stone, m: M(x, 1.3 * s, z, 0, 0.55 * s, 0.1 * s, 0.55 * s) });
  parts.push({ geo: new THREE.ConeGeometry(0.55, 0.4, 4).translate(0, 0.2, 0), color: stone, m: M(x, 1.62 * s, z, Math.PI / 4, s, s, s) });
  glows.push(M(x, 1.47 * s, z, 0, 0.38 * s, 0.32 * s, 0.38 * s));
}
function torii(parts, x, z, ry, s = 1, red = '#c0392b', dark = '#2e2a3a') {
  const c = Math.cos(ry), sn = Math.sin(ry);
  for (const k of [-1, 1]) parts.push({ geo: CYL(0.22, 0.26), color: red, m: M(x + c * k * 2 * s, 0, z - sn * k * 2 * s, 0, s, 4.4 * s, s) });
  parts.push({ geo: BOX, color: dark, m: M(x, 4.4 * s, z, ry, 6 * s, 0.35 * s, 0.6 * s) });
  parts.push({ geo: BOX, color: red, m: M(x, 3.6 * s, z, ry, 5 * s, 0.25 * s, 0.4 * s) });
}
function house(parts, x, z, ry, w = 8, d = 6, h = 3.2, wall = '#efe4cf', wood = '#5a3a2a', roof = '#3b4a63') {
  parts.push({ geo: BOX, color: wall, m: M(x, h / 2, z, ry, w, h, d) });
  // Poutres et piliers sombres
  const c = Math.cos(ry), s = Math.sin(ry);
  for (let i = -2; i <= 2; i++) {
    const ox = (i / 2) * (w / 2);
    parts.push({ geo: BOX, color: wood, m: M(x + c * ox + s * (d / 2 + 0.05), h / 2, z - s * ox + c * (d / 2 + 0.05), ry, 0.2, h, 0.15) });
  }
  parts.push({ geo: BOX, color: wood, m: M(x + s * (d / 2 + 0.06), h * 0.92, z + c * (d / 2 + 0.06), ry, w, 0.22, 0.15) });
  // Toit à quatre pans, débordant
  parts.push({ geo: new THREE.ConeGeometry(1, 1, 4).translate(0, 0.5, 0), color: roof, m: M(x, h, z, ry + Math.PI / 4, w * 0.82, h * 0.7, d * 0.9) });
}
function cherry(trunks, crowns, x, z, s, rand) {
  trunks.push(M(x, 0, z, rand() * 6, s, 3 * s, s, (rand() - 0.5) * 0.2));
  crowns.push(M(x, 3.4 * s, z, rand() * 6, 2.2 * s, 1.6 * s, 2.2 * s));
  crowns.push(M(x + 0.9 * s, 4.1 * s, z - 0.5 * s, rand() * 6, 1.4 * s, 1.1 * s, 1.4 * s));
}

/*
  ---------- Définitions des arènes ----------
  look : étalonnage (exposure, contrast, saturation, lift, gain, vignette, bloom, ink)
*/
export const ARENAS = {
  dojo: {
    name: 'Cour du dojo', weather: 'petals',
    sky: ['#7fb2e6', '#f4e3c8', '#f0e6d6'], fog: [30, 115],
    sun: { color: '#ffe2b8', intensity: 2.8, dir: [0.6, 0.75, 0.3] }, hemi: ['#fff1e0', '#9c8a6e', 1.0],
    look: { exposure: 1.02, contrast: 1.08, saturation: 1.1, gain: '#fff4e6', vignette: 0.32, bloom: 0.45 },
    build({ group, rand, R }) {
      groundDisc(group, '#b9a27e');
      planks(group, R, ['#b88a5c', '#a97b4f', '#c49766'], rand);
      const parts = [], glows = [], trunks = [], crowns = [];
      house(parts, 0, 19, 0, 16, 7, 4.2);
      house(parts, -17, 6, Math.PI / 2.4, 9, 6);
      house(parts, 17, 6, -Math.PI / 2.4, 9, 6);
      for (const a of [0.7, 2.4, 3.9, 5.5]) lantern(parts, glows, Math.cos(a) * (R + 1.6), Math.sin(a) * (R + 1.6), 1.1);
      for (let i = 0; i < 9; i++) { const a = rand() * 6.28, d = R + 5 + rand() * 12; if (Math.sin(a) > 0.6) continue; cherry(trunks, crowns, Math.cos(a) * d, Math.sin(a) * d, 0.9 + rand() * 0.5, rand); }
      torii(parts, 0, -R - 4, 0, 1.1);
      merged(group, parts);
      inst(group, CYL(0.15, 0.25), '#6b4a3a', trunks);
      inst(group, ICO, '#f2a7c3', crowns, { wind: true });
      inst(group, BOX, '#fff', glows, { shadow: false })?.traverse((o) => { o.material = glow('#ffd27a'); });
      mountains(group, '#9fb2c4', rand);
    },
  },
  bambou: {
    name: 'Forêt de bambous', weather: 'leaves',
    sky: ['#8fc4b0', '#d6ead0', '#c9dcc0'], fog: [18, 75],
    sun: { color: '#f6ffd8', intensity: 2.2, dir: [0.3, 0.9, -0.3] }, hemi: ['#e6ffe8', '#4f6e44', 1.1],
    look: { exposure: 1.0, contrast: 1.12, saturation: 1.05, gain: '#f0fff0', lift: '#0a1a10', vignette: 0.45, bloom: 0.55 },
    build({ group, rand, R }) {
      groundDisc(group, '#6f8f55');
      const grass = [];
      for (let i = 0; i < 1400; i++) { const a = rand() * 6.28, d = Math.sqrt(rand()) * 40; grass.push(M(Math.cos(a) * d, 0, Math.sin(a) * d, rand() * 6, 0.035, 0.18 + rand() * 0.22, 0.035)); }
      inst(group, CONE, '#8fb86a', grass, { wind: true, shadow: false });
      const stems = [], knots = [];
      for (let i = 0; i < 320; i++) {
        const a = rand() * 6.28, d = R + 1.5 + Math.pow(rand(), 0.7) * 30, h = 9 + rand() * 9;
        const x = Math.cos(a) * d, z = Math.sin(a) * d;
        stems.push(M(x, 0, z, 0, 0.12 + rand() * 0.06, h, 0.12 + rand() * 0.06, (rand() - 0.5) * 0.08, (rand() - 0.5) * 0.08));
        if (i % 2 === 0) knots.push(M(x, h * (0.5 + rand() * 0.4), z, rand() * 6, 1.1 + rand(), 0.5, 1.1 + rand()));
      }
      inst(group, CYL(1, 1, 7), '#9cc46a', stems, { wind: true });
      inst(group, ICO, '#6fa85a', knots, { wind: true, shadow: false });
      const parts = [];
      for (let i = 0; i < 10; i++) { const a = rand() * 6.28; parts.push({ geo: ICO, color: '#8f9a8c', m: M(Math.cos(a) * (R + 0.8), 0.2, Math.sin(a) * (R + 0.8), rand() * 6, 0.6 + rand() * 0.5, 0.45, 0.6 + rand() * 0.5) }); }
      merged(group, parts);
    },
  },
  ruines: {
    name: 'Ruines au couchant', weather: 'dust',
    sky: ['#5a6fa8', '#ffb37a', '#ff9f7a'], fog: [30, 130],
    sun: { color: '#ffc08a', intensity: 2.3, dir: [-0.8, 0.35, 0.2] }, hemi: ['#ffe2cc', '#5a4a5a', 0.95],
    look: { exposure: 0.98, contrast: 1.1, saturation: 0.95, gain: '#fff0e2', lift: '#100810', vignette: 0.42, bloom: 0.6, bloomThreshold: 0.8 },
    build({ group, rand, R }) {
      groundDisc(group, '#bfa58a');
      tiles(group, R, ['#cdbba0', '#c2ae92', '#d6c6ac', '#b8a488'], rand, 1.4);
      const parts = [];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, d = R + 1.2, h = rand() < 0.35 ? 1 + rand() * 2 : 4 + rand() * 3;
        parts.push({ geo: CYL(0.55, 0.65, 10), color: '#e0c9a6', m: M(Math.cos(a) * d, 0, Math.sin(a) * d, 0, 1, h, 1) });
        if (h > 4 && i % 3 === 0) parts.push({ geo: BOX, color: '#d8bf98', m: M(Math.cos(a) * d, h, Math.sin(a) * d, -a, 1.6, 0.4, 3.4) });
      }
      for (let i = 0; i < 14; i++) { const a = rand() * 6.28, d = R + 3 + rand() * 18; parts.push({ geo: BOX, color: rand() < 0.5 ? '#c9ad86' : '#b89a72', m: M(Math.cos(a) * d, 0.3, Math.sin(a) * d, rand() * 6, 1 + rand() * 2, 0.6 + rand(), 1 + rand() * 1.5, rand() * 0.3) }); }
      // Grande arche brisée
      parts.push({ geo: CYL(0.8, 0.9, 10), color: '#e0c9a6', m: M(-4, 0, R + 7, 0, 1, 8, 1) });
      parts.push({ geo: CYL(0.8, 0.9, 10), color: '#e0c9a6', m: M(4, 0, R + 7, 0, 1, 5, 1) });
      parts.push({ geo: BOX, color: '#d8bf98', m: M(-1.5, 8, R + 7, 0, 6, 1, 1.6, 0, -0.12) });
      merged(group, parts);
      mountains(group, '#8a5a6a', rand, 12, 70);
    },
  },
  temple: {
    name: 'Toit du temple sous la pluie', weather: 'rain', storm: true,
    sky: ['#2a3348', '#5a6478', '#3a4152'], fog: [16, 70],
    sun: { color: '#b8c8ff', intensity: 1.4, dir: [0.2, 0.9, 0.4] }, hemi: ['#8a9ac0', '#20242e', 1.0],
    look: { exposure: 1.1, contrast: 1.2, saturation: 0.85, gain: '#dfe8ff', lift: '#0c1220', vignette: 0.55, bloom: 0.9, bloomThreshold: 0.7, ink: '#0a0a12' },
    build({ group, rand, R }) {
      groundDisc(group, '#1f2430', 140, -6);
      // Toit en tuiles : rangées de demi-cylindres
      const tilesP = [];
      for (let z = -R - 1; z < R + 1; z += 0.5) {
        const half = Math.sqrt(Math.max(0, (R + 1) ** 2 - z * z));
        if (half < 0.5) continue;
        tilesP.push({ geo: new THREE.CylinderGeometry(0.22, 0.22, 1, 6, 1, false, 0, Math.PI), color: Math.round(z * 2) % 2 ? '#3d4a63' : '#45536e', m: M(0, 0, z, 0, 1, half * 2, 1, 0, Math.PI / 2) });
      }
      merged(group, tilesP, { shadow: false });
      const parts = [], glows = [];
      // Faîtages et ornements
      parts.push({ geo: BOX, color: '#2a3040', m: M(0, 0.25, 0, 0, 2 * R + 2, 0.35, 0.5) });
      for (const k of [-1, 1]) parts.push({ geo: new THREE.ConeGeometry(0.5, 1.6, 5).translate(0, 0.8, 0), color: '#c9a646', m: M(k * (R + 1), 0.4, 0, 0, 1, 1, 1, 0, -k * 0.4) });
      // Toits voisins plus bas, lanternes rouges
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3, d = R + 9 + rand() * 6;
        parts.push({ geo: new THREE.ConeGeometry(1, 1, 4).translate(0, 0.5, 0), color: '#2e3850', m: M(Math.cos(a) * d, -6, Math.sin(a) * d, a, 7, 4 + rand() * 3, 7) });
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, d = R + 0.8;
        parts.push({ geo: CYL(0.03, 0.03), color: '#1a1a22', m: M(Math.cos(a) * d, 1.6, Math.sin(a) * d, 0, 1, 1, 1) });
        glows.push(M(Math.cos(a) * d, 1.35, Math.sin(a) * d, 0, 0.35, 0.5, 0.35));
      }
      merged(group, parts);
      inst(group, ICO, '#fff', glows, { shadow: false })?.traverse((o) => { o.material = glow('#ff6a4a', 3); });
      mountains(group, '#2a3040', rand, 10, 60);
    },
  },
  neige: {
    name: 'Sanctuaire enneigé', weather: 'snow',
    sky: ['#8fb0d8', '#e6eef8', '#dfe8f2'], fog: [25, 110],
    sun: { color: '#e8f0ff', intensity: 1.9, dir: [0.5, 0.6, -0.5] }, hemi: ['#e6eefa', '#7a8aa8', 0.9],
    look: { exposure: 0.9, contrast: 1.08, saturation: 0.95, gain: '#eef4ff', lift: '#06101c', vignette: 0.38, bloom: 0.4 },
    build({ group, rand, R }) {
      groundDisc(group, '#dfe7f2');
      tiles(group, R, ['#b8c4d4', '#c4cede', '#aebbcd'], rand, 1.6);
      const parts = [], glows = [], pines = [];
      torii(parts, 0, R + 3, 0, 1.3);
      torii(parts, 0, R + 9, 0, 1.15);
      for (const a of [0.4, 2.7, 3.6, 5.8]) lantern(parts, glows, Math.cos(a) * (R + 1.8), Math.sin(a) * (R + 1.8), 1.15, '#b8c0cc');
      for (let i = 0; i < 9; i++) { const a = rand() * 6.28, d = R + 2 + rand() * 6; parts.push({ geo: ICO, color: '#f4f8ff', m: M(Math.cos(a) * d, 0, Math.sin(a) * d, rand() * 6, 1.5 + rand() * 2, 0.6 + rand() * 0.5, 1.5 + rand() * 2) }); }
      for (let i = 0; i < 40; i++) {
        const a = rand() * 6.28, d = R + 7 + rand() * 30, s = 0.8 + rand() * 0.8;
        if (Math.abs(Math.cos(a)) < 0.25 && Math.sin(a) > 0) continue; // allée du torii
        for (const [rad, y, h] of [[1.9, 1.2, 2.2], [1.4, 2.6, 2], [0.9, 3.8, 1.8]]) pines.push(M(Math.cos(a) * d, y * s, Math.sin(a) * d, rand() * 6, rad * s, h * s, rad * s));
      }
      merged(group, parts);
      inst(group, CONE, '#4f7a72', pines, { wind: true });
      inst(group, BOX, '#fff', glows, { shadow: false })?.traverse((o) => { o.material = glow('#ffd27a'); });
      mountains(group, '#b8c8dc', rand, 14, 75);
    },
  },
  pont: {
    name: 'Pont dans la brume', weather: 'dust',
    sky: ['#9aa6b8', '#dfe4ea', '#e8ecf0'], fog: [14, 60],
    sun: { color: '#fff6e8', intensity: 1.8, dir: [0.2, 0.8, 0.5] }, hemi: ['#f0f4f8', '#7a8494', 1.25],
    look: { exposure: 1.04, contrast: 1.05, saturation: 0.8, gain: '#f4f6f8', vignette: 0.5, bloom: 0.35 },
    build({ group, rand, R }) {
      // Plateforme de planches suspendue au-dessus du vide
      planks(group, R + 0.6, ['#8a6a4a', '#7a5c3e', '#9a7654'], rand);
      const parts = [];
      parts.push({ geo: CYL(R + 0.8, R + 0.4, 24), color: '#5a4430', m: M(0, -0.9, 0, 0, 1, 0.9, 1) });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2, d = R + 0.7;
        parts.push({ geo: CYL(0.1, 0.12, 6), color: '#5a4430', m: M(Math.cos(a) * d, 0, Math.sin(a) * d, 0, 1, 1.3, 1) });
      }
      // Ponts de corde vers deux pitons rocheux
      for (const k of [-1, 1]) {
        parts.push({ geo: BOX, color: '#7a5c3e', m: M(0, -0.05, k * (R + 9), 0, 2.2, 0.12, 16) });
        parts.push({ geo: CYL(6, 4, 7), color: '#6a7480', m: M(0, -30, k * (R + 22), 0, 1, 30, 1) });
      }
      // Pics dans la brume
      for (let i = 0; i < 16; i++) { const a = rand() * 6.28, d = 30 + rand() * 50; parts.push({ geo: CONE, color: '#7a8494', m: M(Math.cos(a) * d, -40, Math.sin(a) * d, rand() * 6, 5 + rand() * 6, 45 + rand() * 25, 5 + rand() * 6) }); }
      merged(group, parts);
      const rail = new THREE.Mesh(new THREE.TorusGeometry(R + 0.7, 0.03, 4, 64).rotateX(Math.PI / 2), mat('#c9b48a'));
      rail.position.y = 1.15;
      group.add(rail);
    },
  },
  sommet: {
    name: 'Pagode au clair de lune', weather: 'petals',
    sky: ['#141a34', '#3a3460', '#2a2848'], fog: [22, 100],
    sun: { color: '#c8d4ff', intensity: 1.6, dir: [-0.4, 0.8, 0.4] }, hemi: ['#8a8ac8', '#1a1628', 1.0],
    look: { exposure: 1.15, contrast: 1.15, saturation: 1.0, gain: '#e8e4ff', lift: '#0a0818', vignette: 0.5, bloom: 1.0, bloomThreshold: 0.68, ink: '#06040c' },
    build(ctx) {
      ARENAS.temple.build(ctx);
      // Pleine lune lumineuse
      const moon = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 16), glow('#fff4d8', 2.2));
      moon.position.set(-60, 55, 90);
      ctx.group.add(moon);
    },
  },
};
for (const [id, a] of Object.entries(ARENAS)) a.id = id;

// Arène de chaque étage (champion au sommet)
export const ARENA_BY_FLOOR = ['dojo', 'bambou', 'ruines', 'temple', 'neige', 'pont', 'bambou', 'sommet'];
