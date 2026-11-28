import * as THREE from 'three';
import { B } from '../world/blocks.js';
import { patchToon, toonGradient } from '../core/ToonMaterials.js';
import { ARENAS } from './arenas.js';
import { rng } from '../world/noise.js';

/*
  Arène de duel : sol plat circulaire entouré d'un mur invisible.
  Expose la même interface que World (collisions, sol, raycasts) pour que joueur,
  adversaires, sorts et caméra fonctionnent sans changement.
  Le décor (ARENAS dans src/duel/arenas.js) est construit à part.
*/
export class Arena {
  constructor(scene, { radius = 11, name = 'Arène', biome = 0, seed = 1 } = {}) {
    this.scene = scene;
    this.radius = radius;
    this.seed = seed;
    this.ready = true;
    this.progress = 1;
    this.lowpoly = true;
    this.name = name;
    // Compatibilité avec le code prévu pour l'île
    this.gen = {
      seed, island: { biome, name, arenas: [{ x: 0, z: 0, r: radius, level: -1, kind: 'start' }] },
      tint: () => 0.5, column: () => ({ h: 0, biome }),
    };
    this.group = new THREE.Group();
    scene.add(this.group);
  }
  update() {}
  isLoaded() { return true; }
  biomeAt() { return this.gen.island.biome; }
  setViewDistance() {}
  // Mur circulaire invisible (hauteur 6 m)
  isSolidAt(x, y, z) { return y >= 0 && y < 6 && Math.hypot(x + 0.5, z + 0.5) > this.radius + 0.6; }
  getBlock(x, y) { return y < 0 ? B.STONE : B.AIR; }
  groundHeight() { return 0; }
  surfaceY() { return 0; }
  _rayGround(o, d, max) {
    if (d.y >= -1e-4) return max;
    const t = -o.y / d.y;
    return t >= 0 && t < max ? t : max;
  }
  raycast(o, d, max) { return this._rayGround(o, d, max); }
  cameraRaycast(o, d, max) { return this._rayGround(o, d, max); }
  shotRaycast(o, d, max) { return this._rayGround(o, d, max); }
  get stats() { return { chunks: 0, pending: 0, tris: 0 }; }

  // Sol simple (remplacé par le décor de l'arène)
  basicFloor(color = '#cdb38f') {
    const m = new THREE.Mesh(new THREE.CircleGeometry(this.radius + 6, 48).rotateX(-Math.PI / 2),
      patchToon(new THREE.MeshToonMaterial({ color, gradientMap: toonGradient() })));
    m.receiveShadow = true;
    this.group.add(m);
    return m;
  }
  // Construit le décor d'une arène (vide l'ancien) ; renvoie sa définition
  build(id) {
    const def = ARENAS[id] || ARENAS.dojo;
    this._clear();
    def.build({ group: this.group, rand: rng(this.seed + id.length * 97), R: this.radius });
    this.name = def.name;
    this.def = def;
    return def;
  }
  _clear() {
    for (const o of [...this.group.children]) {
      this.group.remove(o);
      o.traverse((m) => {
        if (!m.isMesh) return;
        m.geometry.dispose();
        if (!m.material.userData?.shared) m.material.dispose();
      });
    }
  }
  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (!o.material.userData?.shared) o.material.dispose?.(); } });
  }
}
