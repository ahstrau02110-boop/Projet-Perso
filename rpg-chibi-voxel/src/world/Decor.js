import * as THREE from 'three';
import { patchToon, toonGradient } from '../core/ToonMaterials.js';
import { rng } from './noise.js';

/*
  Décor low-poly instancié (1 appel de rendu par pièce) : arbres, cerisiers, sapins,
  buissons, cactus, rochers, piliers. Géométries en facettes plates (non indexées).
  Les collisions restent assurées par les voxels de décor posés par le générateur.
*/
const flat = (g) => { const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); return n; };
const mat = (color) => patchToon(new THREE.MeshToonMaterial({ color, gradientMap: toonGradient() }));

// Palette par biome (0 prairie, 1 forêt, 2 désert, 3 neige)
const LEAF = ['#6fae5a', '#4f9a63', '#8fae5a', '#5a8f7a'];
const BLOSSOM = '#f2a7c3';
const TRUNK = '#8a6448';
const ROCK = ['#9c97a8', '#8f9a92', '#c9a27a', '#aab3c6'];
const PILLAR = ['#d8d2e4', '#c9d6c9', '#e6cfa3', '#e4ecf7'];

const PARTS = {
  trunk: { geo: () => flat(new THREE.CylinderGeometry(0.16, 0.26, 1, 6)), color: TRUNK },
  crown: { geo: () => flat(new THREE.IcosahedronGeometry(1, 0)), color: '#ffffff' },
  cone: { geo: () => flat(new THREE.ConeGeometry(1, 1, 7)), color: '#ffffff' },
  bush: { geo: () => flat(new THREE.IcosahedronGeometry(1, 0)), color: '#ffffff' },
  cactus: { geo: () => flat(new THREE.CylinderGeometry(0.26, 0.3, 1, 7)), color: '#6fae6a' },
  rock: { geo: () => flat(new THREE.DodecahedronGeometry(1, 0)), color: '#ffffff' },
  pillar: { geo: () => flat(new THREE.CylinderGeometry(0.5, 0.58, 1, 6)), color: '#ffffff' },
  cap: { geo: () => flat(new THREE.CylinderGeometry(0.68, 0.68, 0.25, 6)), color: '#ffffff' },
};

export class Decor {
  constructor(scene, biome, seed) {
    this.scene = scene;
    this.biome = biome;
    this.r = rng(seed * 3 + 17);
    this.items = Object.fromEntries(Object.keys(PARTS).map((k) => [k, []]));
    this.group = new THREE.Group();
    scene.add(this.group);
  }

  // Ajoute les pièces d'un objet de décor (matrice + couleur par instance)
  add(o) {
    const r = this.r, b = this.biome;
    const P = (part, x, y, z, sx, sy, sz, color, ry = r() * 6.28, rx = 0) => {
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)),
        new THREE.Vector3(sx, sy, sz),
      );
      this.items[part].push({ m, c: new THREE.Color(color).offsetHSL(0, 0, (r() - 0.5) * 0.06) });
    };
    switch (o.t) {
      case 'tree': {
        const h = o.h;
        P('trunk', o.x, o.y + h / 2, o.z, 1, h + 0.4, 1, TRUNK);
        const leaf = o.leaf === 'blossom' ? BLOSSOM : LEAF[b];
        P('crown', o.x, o.y + h + 0.4, o.z, 2.1, 1.75, 2.1, leaf, r() * 6, 0.3);
        P('crown', o.x + 0.6, o.y + h + 1.2, o.z - 0.3, 1.3, 1.1, 1.3, leaf);
        break;
      }
      case 'pine': {
        const h = o.h;
        P('trunk', o.x, o.y + 1, o.z, 0.8, 2.2, 0.8, TRUNK);
        const leaf = LEAF[3];
        [[2.1, 2.0, 1.8], [1.7, 1.9, 3.1], [1.25, 1.8, 4.3], [0.8, 1.5, 5.3]].forEach(([rad, hh, y]) => {
          P('cone', o.x, o.y + y * (h / 6), o.z, rad, hh, rad, leaf);
        });
        if (b === 3) P('cone', o.x, o.y + 5.9 * (h / 6), o.z, 0.45, 0.6, 0.45, '#f4f8ff');
        break;
      }
      case 'bush':
        P('bush', o.x, o.y + 0.35, o.z, o.s, o.s * 0.75, o.s, LEAF[b]);
        break;
      case 'cactus': {
        const h = o.h;
        P('cactus', o.x, o.y + h / 2, o.z, 1, h, 1, '#6fae6a', 0);
        if (h >= 3) {
          // Bras : segment horizontal + segment vertical
          const side = o.r < 0.5 ? 1 : -1;
          P('cactus', o.x + side * 0.4, o.y + h * 0.5, o.z, 0.6, 0.6, 0.6, '#6fae6a', 0, 0);
          P('cactus', o.x + side * 0.62, o.y + h * 0.5 + 0.45, o.z, 0.7, 0.9, 0.7, '#6fae6a', 0);
        }
        break;
      }
      case 'rock': {
        const s = o.s * 1.15;
        P('rock', o.x, o.y + s * 0.15, o.z, s * (1 + r() * 0.3), s * 0.85, s, ROCK[b], r() * 6, r() * 0.6);
        break;
      }
      case 'pillar':
        P('pillar', o.x, o.y + o.h / 2, o.z, 1, o.h, 1, PILLAR[b], 0);
        P('cap', o.x, o.y + o.h + 0.05, o.z, 1, 1, 1, PILLAR[b], 0);
        break;
    }
  }

  // Construit un InstancedMesh par pièce
  build() {
    for (const [part, list] of Object.entries(this.items)) {
      if (!list.length) continue;
      const def = PARTS[part];
      const im = new THREE.InstancedMesh(def.geo(), mat('#ffffff'), list.length);
      list.forEach((it, i) => { im.setMatrixAt(i, it.m); im.setColorAt(i, it.c); });
      im.castShadow = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      this.group.add(im);
    }
  }
}
