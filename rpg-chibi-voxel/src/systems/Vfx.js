import * as THREE from 'three';
import { toon } from '../core/ToonMaterials.js';

/*
  Effets visuels éphémères (sorts, reliques) : onde de choc, éclair, pics de glace, soin.
  Chaque effet = un objet 3D + une fonction d'animation k ∈ [0,1] sur sa durée de vie.
*/
const add = (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });

export class Vfx {
  constructor(game) {
    this.game = game;
    this.list = [];
  }
  _push(obj, life, anim) {
    this.game.scene.add(obj);
    this.list.push({ obj, life, t: 0, anim });
  }

  // Anneau qui s'étend au sol + éclat
  blast(pos, radius, color = '#ffffff') {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 40), add(color));
    ring.rotation.x = -Math.PI / 2;
    const flash = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), add(color));
    g.add(ring, flash);
    g.position.set(pos.x, pos.y + 0.15, pos.z);
    this._push(g, 0.45, (k) => {
      ring.scale.setScalar(0.3 + k * radius);
      ring.material.opacity = 1 - k;
      flash.scale.setScalar(0.3 + k * radius * 0.5);
      flash.material.opacity = 0.6 * (1 - k) * (1 - k);
    });
    this.game.particles.burst(g.position, { n: 14, color, speed: radius * 2, up: 2, size: 0.12, life: 0.5 });
  }

  // Éclair en zigzag entre deux points
  bolt(from, to, color = '#fff27a') {
    const g = new THREE.Group();
    const pts = [from.clone()];
    const n = 7;
    for (let i = 1; i < n; i++) {
      const p = from.clone().lerp(to, i / n);
      p.x += (Math.random() - 0.5) * 0.6; p.y += (Math.random() - 0.5) * 0.4; p.z += (Math.random() - 0.5) * 0.6;
      pts.push(p);
    }
    pts.push(to.clone());
    const mat = add(color), core = add('#ffffff');
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const len = a.distanceTo(b);
      for (const [r, m] of [[0.09, mat], [0.035, core]]) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 5), m);
        c.position.copy(a).lerp(b, 0.5);
        c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        g.add(c);
      }
    }
    this._push(g, 0.25, (k) => { mat.opacity = core.opacity = k < 0.5 ? 1 : (1 - k) * 2; g.visible = Math.random() > 0.15; });
    this.game.particles.burst(to, { n: 8, color, speed: 3, up: 2, size: 0.08, life: 0.35 });
  }

  // Pics de glace qui jaillissent du sol puis fondent
  iceSpike(pos, h = 1.2) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.22, h, 6), toon('#cfe9ff', { transparent: true, opacity: 0.9 }));
    m.position.set(pos.x, pos.y, pos.z);
    m.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * 6, (Math.random() - 0.5) * 0.5);
    m.castShadow = true;
    this._push(m, 1.1, (k) => {
      const s = k < 0.15 ? k / 0.15 : k > 0.7 ? (1 - k) / 0.3 : 1;
      m.scale.set(s, s, s);
      m.position.y = pos.y + (h / 2) * s - 0.1;
    });
  }

  // Étincelles vertes montantes (vol de vie, soin)
  heal(target) {
    const p = target.position.clone(); p.y += 1;
    this.game.particles.burst(p, { n: 10, color: '#9ee6a8', speed: 1.2, up: 3, size: 0.1, life: 0.6, gravity: -2 });
  }

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      e.t += dt;
      const k = Math.min(1, e.t / e.life);
      e.anim(k);
      if (k >= 1) {
        this.game.scene.remove(e.obj);
        e.obj.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material.blending === THREE.AdditiveBlending) o.material.dispose(); } });
        this.list.splice(i, 1);
      }
    }
  }
}
