import * as THREE from 'three';
import { toon } from '../core/ToonMaterials.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/*
  Accessoires de tenue (accessoires et pièces d'équipement, pas des corps humains) :
  formes simples accrochées aux os via des sockets « alignés » (axes du personnage :
  Y vers le haut, Z vers l'avant, en pose de repos). Mesures en mètres pour un humain de 1,8 m.
  Chaque accessoire : (char, colors) => ajoute ses meshes. colors = { a: principale, b: secondaire }
*/
const M = (geo, color, opts) => {
  const m = new THREE.Mesh(geo, toon(color, opts));
  m.castShadow = false; // petits accessoires : ombre inutile (économie de rendu)
  return m;
};

export const ACCESSORIES = {
  // Bandeau noué avec deux pans dans le dos
  headband(ch, c) {
    const s = ch.alignedSocket('Head');
    const band = M(new THREE.TorusGeometry(0.1, 0.016, 6, 20), c.a);
    band.rotation.x = Math.PI / 2 + 0.15;
    band.position.set(0, 0.085, 0.01);
    s.add(band);
    for (const k of [-1, 1]) {
      const tail = M(new THREE.BoxGeometry(0.03, 0.16, 0.008), c.a);
      tail.position.set(k * 0.025, 0.04, -0.12);
      tail.rotation.set(0.5, 0, k * 0.25);
      s.add(tail);
    }
  },
  // Chapeau de paille conique
  strawHat(ch, c) {
    const s = ch.alignedSocket('Head');
    const hat = M(new THREE.ConeGeometry(0.3, 0.14, 16), c.b || '#f3d9a0');
    hat.position.set(0, 0.23, 0);
    s.add(hat);
  },
  // Capuche / bonnet rond
  hood(ch, c) {
    const s = ch.alignedSocket('Head');
    const h = M(new THREE.SphereGeometry(0.135, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), c.a);
    h.position.set(0, 0.09, -0.01);
    s.add(h);
  },
  // Bonnet à pompon (neige)
  beanie(ch, c) {
    ACCESSORIES.hood(ch, c);
    const s = ch.alignedSocket('Head');
    const p = M(new THREE.SphereGeometry(0.045, 10, 8), c.b || '#ffffff');
    p.position.set(0, 0.25, -0.01);
    s.add(p);
  },
  // Masque couvrant le bas du visage
  mask(ch, c) {
    const s = ch.alignedSocket('Head');
    const m = M(new THREE.SphereGeometry(0.118, 14, 8, -Math.PI * 0.45, Math.PI * 0.9, Math.PI * 0.5, Math.PI * 0.3), c.b || '#3b3350');
    m.position.set(0, 0.135, 0.015);
    s.add(m);
  },
  // Petites cornes (démons des sables, yétis)
  horns(ch, c) {
    const s = ch.alignedSocket('Head');
    for (const k of [-1, 1]) {
      const h = M(new THREE.ConeGeometry(0.03, 0.13, 8), c.b || '#fff4e0');
      h.position.set(k * 0.07, 0.21, 0.02);
      h.rotation.z = -k * 0.35;
      s.add(h);
    }
  },
  // Fleur sur l'oreille
  flower(ch, c) {
    const s = ch.alignedSocket('Head');
    const g = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const p = M(new THREE.SphereGeometry(0.03, 8, 6), c.b || '#ffc4da');
      const a = (i / 5) * Math.PI * 2;
      p.position.set(Math.cos(a) * 0.035, Math.sin(a) * 0.035, 0);
      p.scale.z = 0.4;
      g.add(p);
    }
    g.add(M(new THREE.SphereGeometry(0.02, 8, 6), '#ffe27a'));
    g.position.set(0.1, 0.12, 0.03);
    g.rotation.y = Math.PI / 2;
    s.add(g);
  },
  // Couronne (boss)
  crown(ch, c) {
    const s = ch.alignedSocket('Head');
    const cr = M(new THREE.CylinderGeometry(0.11, 0.1, 0.07, 10, 1, true), '#ffd25e', { side: THREE.DoubleSide });
    cr.position.set(0, 0.2, 0);
    for (let i = 0; i < 6; i++) {
      const p = M(new THREE.ConeGeometry(0.022, 0.06, 4), '#ffd25e');
      const a = (i / 6) * Math.PI * 2;
      p.position.set(Math.cos(a) * 0.105, 0.06, Math.sin(a) * 0.105);
      cr.add(p);
    }
    s.add(cr);
  },
  // Écharpe autour du cou avec un pan
  scarf(ch, c) {
    const s = ch.alignedSocket('neck_01');
    const r = M(new THREE.TorusGeometry(0.075, 0.03, 8, 16), c.b || c.a);
    r.rotation.x = Math.PI / 2;
    r.position.set(0, 0.02, 0.01);
    const t = M(new THREE.BoxGeometry(0.07, 0.25, 0.02), c.b || c.a);
    t.position.set(0.05, -0.1, -0.08);
    t.rotation.x = 0.3;
    s.add(r, t);
  },
  // Épaulettes rondes
  shoulders(ch, c) {
    for (const side of ['l', 'r']) {
      const s = ch.alignedSocket(`upperarm_${side}`);
      const p = M(new THREE.SphereGeometry(0.085, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), c.b || c.a);
      p.position.set(0, 0.03, 0);
      p.scale.set(1.1, 0.8, 1.1);
      s.add(p);
    }
  },
  // Ceinture de kimono nouée
  belt(ch, c) {
    const s = ch.alignedSocket('pelvis');
    const b = M(new THREE.TorusGeometry(0.15, 0.03, 6, 20), c.b || '#3b3350');
    b.rotation.x = Math.PI / 2;
    b.scale.set(1, 0.75, 1);
    b.position.set(0, 0.08, 0.01);
    const k = M(new THREE.BoxGeometry(0.06, 0.14, 0.02), c.b || '#3b3350');
    k.position.set(0.05, 0.01, 0.12);
    k.rotation.z = 0.3;
    s.add(b, k);
  },
  // Protège-poignets
  wraps(ch, c) {
    for (const side of ['l', 'r']) {
      const s = ch.alignedSocket(`lowerarm_${side}`);
      const w = M(new THREE.CylinderGeometry(0.042, 0.04, 0.1, 10), c.b || '#fffaf3');
      // L'avant-bras est horizontal (pose en T) : cylindre couché le long de X
      w.rotation.z = Math.PI / 2;
      w.position.set(side === 'l' ? 0.17 : -0.17, 0, 0);
      s.add(w);
    }
  },
  // Carquois / sac dans le dos
  quiver(ch, c) {
    const s = ch.alignedSocket('spine_03');
    const q = M(new THREE.CylinderGeometry(0.06, 0.05, 0.38, 10), c.b || '#c9a27e');
    q.position.set(0, 0.02, -0.16);
    q.rotation.z = 0.5;
    s.add(q);
  },
  // Cape courte
  cape(ch, c) {
    const s = ch.alignedSocket('spine_03');
    const k = M(new THREE.PlaneGeometry(0.42, 0.7), c.b || c.a, { side: THREE.DoubleSide });
    k.position.set(0, -0.25, -0.14);
    k.rotation.x = 0.12;
    s.add(k);
  },
};

/*
  Optimisation : fusionne les pièces d'accessoires accrochées à un même socket et partageant
  le même matériau (une couronne + ses pointes = 1 seul mesh). Divise les appels de dessin.
*/
export function mergeAccessories(ch) {
  for (const [k, sock] of Object.entries(ch.sockets)) {
    if (!k.startsWith('aligned_')) continue;
    const byMat = new Map();
    sock.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(sock.matrixWorld).invert();
    sock.traverse((o) => {
      if (!o.isMesh || o === sock) return;
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      if (!byMat.has(o.material)) byMat.set(o.material, []);
      byMat.get(o.material).push(g);
    });
    if (!byMat.size) continue;
    for (const c of [...sock.children]) sock.remove(c);
    for (const [mat, geos] of byMat) {
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.userData.owned = true; // géométrie propre à ce perso : libérée à sa disparition
      sock.add(mesh);
    }
  }
}
