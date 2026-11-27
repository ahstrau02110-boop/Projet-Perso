import * as THREE from 'three';
import { toon } from '../core/ToonMaterials.js';

/*
  Pièces procédurales collées sur la tête (ou le torse) d'un rig pour créer des créatures :
  oreilles, cornes, chapeaux de champignon, pétales... Tout en formes simples.
  Chaque fonction reçoit (rig, R = rayon de tête, colors) et ajoute ses meshes.
*/
const ink = new THREE.MeshBasicMaterial({ color: '#3b3350' });
const sph = (r, mat) => new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat);
const cone = (r, h, mat, seg = 10) => new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat);

// Place un objet à la surface de la tête selon des angles (azimut a, élévation e)
function onHead(m, R, a, e, lift = 0.92) {
  m.position.set(Math.sin(a) * Math.cos(e) * R * lift, Math.sin(e) * R * lift, Math.cos(a) * Math.cos(e) * R * lift);
  return m;
}

export const PARTS = {
  earsCat(rig, R, c) {
    for (const s of [-1, 1]) {
      const e = onHead(cone(0.13, 0.22, toon(c.outfit), 4), R, s * 0.7, 0.95);
      e.rotation.z = -s * 0.45;
      rig.head.add(e);
    }
  },
  earsBunny(rig, R, c) {
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.38, 4, 8), toon(c.skin));
      onHead(e, R, s * 0.35, 1.25, 1.1);
      e.position.y += 0.15;
      e.rotation.z = -s * 0.25;
      const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.28, 4, 6), toon('#ffc4da'));
      inner.position.z = 0.04;
      e.add(inner);
      rig.head.add(e);
    }
  },
  earsRound(rig, R, c) {
    for (const s of [-1, 1]) rig.head.add(onHead(sph(0.1, toon(c.outfit)), R, s * 0.9, 0.85));
  },
  earsBig(rig, R, c) {
    for (const s of [-1, 1]) {
      const e = sph(0.17, toon(c.skin));
      e.scale.set(1, 1.2, 0.35);
      onHead(e, R, s * 1.1, 0.75, 1.0);
      e.rotation.y = s * 0.8;
      rig.head.add(e);
    }
  },
  hornsCurl(rig, R, c) {
    for (const s of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.04, 6, 12, Math.PI * 1.4), toon('#e9c48f'));
      onHead(h, R, s * 1.2, 0.5, 1.0);
      h.rotation.y = s * Math.PI / 2;
      rig.head.add(h);
    }
  },
  hornsSmall(rig, R) {
    for (const s of [-1, 1]) {
      const h = onHead(cone(0.06, 0.2, toon('#fff4e0'), 6), R, s * 0.45, 1.05, 0.98);
      h.rotation.z = -s * 0.35;
      rig.head.add(h);
    }
  },
  wool(rig, R, c) {
    // Toison : petites boules autour du crâne
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      rig.head.add(onHead(sph(0.11, toon('#ffffff')), R, a, 0.75, 0.95));
    }
  },
  petals(rig, R) {
    for (let i = 0; i < 8; i++) {
      const p = sph(0.12, toon(i % 2 ? '#ffc4da' : '#ffe9b8'));
      p.scale.set(1, 0.4, 0.7);
      const a = (i / 8) * Math.PI * 2;
      p.position.set(Math.cos(a) * R * 1.02, Math.sin(a) * R * 1.02, -0.05);
      p.rotation.z = a;
      rig.head.add(p);
    }
  },
  frogEyes(rig, R, c) {
    for (const s of [-1, 1]) {
      const e = onHead(sph(0.11, toon(c.skin)), R, s * 0.45, 0.85, 1.0);
      const pupil = sph(0.045, ink);
      pupil.position.set(0, 0.02, 0.09);
      e.add(pupil);
      rig.head.add(e);
    }
  },
  antenna(rig, R) {
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.22, 4), ink);
      l.position.y = 0.11;
      const b = sph(0.04, toon('#fff7a8'));
      b.position.y = 0.23;
      g.add(l, b);
      onHead(g, R, s * 0.35, 1.2, 0.95);
      g.rotation.z = -s * 0.35;
      rig.head.add(g);
    }
  },
  capMushroom(rig, R) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(R * 1.25, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon('#ff9fbf'));
    cap.position.y = R * 0.35;
    cap.scale.y = 0.7;
    for (let i = 0; i < 5; i++) {
      const d = sph(0.06, toon('#ffffff'));
      const a = (i / 5) * Math.PI * 2;
      d.position.set(Math.cos(a) * R * 0.75, R * 0.85, Math.sin(a) * R * 0.75);
      d.scale.y = 0.4;
      cap.add(d);
    }
    rig.head.add(cap);
  },
  capAcorn(rig, R) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(R * 1.05, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon('#c9a27e'));
    cap.position.y = R * 0.3;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 6), toon('#a37f62'));
    stem.position.y = R * 1.35;
    rig.head.add(cap, stem);
  },
  tusks(rig, R) {
    for (const s of [-1, 1]) {
      const t = onHead(cone(0.035, 0.16, toon('#fffaf3'), 6), R, s * 0.3, -0.45, 1.0);
      t.rotation.x = Math.PI * 0.85;
      rig.head.add(t);
    }
  },
  beak(rig, R) {
    const b = onHead(cone(0.07, 0.16, toon('#ffcf6e'), 8), R, 0, -0.15, 1.0);
    b.rotation.x = Math.PI / 2;
    rig.head.add(b);
  },
  crystal(rig, R) {
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), toon('#cfe9ff'));
    c.scale.y = 1.6;
    c.position.y = R + 0.18;
    rig.head.add(c);
  },
  spikes(rig, R) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const sp = onHead(cone(0.03, 0.12, toon('#fff4e0'), 4), R, a, 0.4 + (i % 2) * 0.5, 0.98);
      sp.lookAt(sp.position.clone().multiplyScalar(2));
      sp.rotateX(Math.PI / 2);
      rig.head.add(sp);
    }
  },
  hump(rig, R, c) {
    const h = sph(0.14, toon(c.outfit));
    h.position.set(0, 0.25, -0.12);
    rig.torso.add(h);
  },
  tailSting(rig, R, c) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 10, Math.PI * 1.2), toon(c.outfit));
    t.position.set(0, 0.25, -0.2);
    t.rotation.y = Math.PI / 2;
    const tip = cone(0.05, 0.1, toon('#3b3350'), 6);
    tip.position.set(0, 0.5, -0.3);
    rig.torso.add(t, tip);
  },
  crown(rig, R) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.12, 8, 1, true), toon('#ffd25e', { side: THREE.DoubleSide }));
    c.position.y = R * 0.98;
    for (let i = 0; i < 5; i++) {
      const p = cone(0.04, 0.1, toon('#ffd25e'), 4);
      const a = (i / 5) * Math.PI * 2;
      p.position.set(Math.cos(a) * 0.16, 0.1, Math.sin(a) * 0.16);
      c.add(p);
    }
    rig.head.add(c);
  },
  beard(rig, R) {
    const b = sph(0.2, toon('#e9f5e0'));
    b.scale.set(1.2, 0.8, 0.6);
    b.position.set(0, -R * 0.75, R * 0.55);
    rig.head.add(b);
  },
};
