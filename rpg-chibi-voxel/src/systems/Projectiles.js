import * as THREE from 'three';
import { toon } from '../core/ToonMaterials.js';

/*
  Projectiles : orbe toon + halo additif. Gravité légère, collision voxel (raycast sur le
  segment parcouru) puis contre les hurtbox (cylindres) des cibles de l'équipe adverse.
*/
const geo = new THREE.SphereGeometry(1, 12, 8);
export class Projectiles {
  constructor(game) {
    this.game = game;
    this.list = [];
  }
  spawn({ from, dir, speed = 22, gravity = 3, damage = 10, team = 'player', color = '#ffe27a', radius = 0.14, life = 2.5, owner = null, onImpact = null }) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(geo, toon(color));
    core.scale.setScalar(radius);
    const halo = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    halo.scale.setScalar(radius * 2.2);
    g.add(core, halo);
    g.position.copy(from);
    this.game.scene.add(g);
    this.list.push({ g, core, halo, vel: dir.clone().normalize().multiplyScalar(speed), gravity, damage, team, color, radius, life, owner, onImpact });
  }
  // Contre parfait sur un projectile : renvoyé vers son lanceur, plus rapide et plus fort
  _reflect(p, by) {
    const pos = p.g.position;
    const speed = p.vel.length() * 1.6;
    if (p.owner?.alive) {
      const to = p.owner.position.clone();
      to.y += (p.owner.height || 1) * 0.6;
      p.vel.subVectors(to, pos).normalize().multiplyScalar(speed);
    } else p.vel.multiplyScalar(-1.6);
    p.team = by.team;
    p.owner = by;
    p.damage *= 2;
    p.gravity = 0;
    p.life = 2;
    p.color = '#ffd25e';
    p.core.material = toon('#ffd25e');
    p.halo.material.color.set('#ffd25e');
    pos.addScaledVector(p.vel, 0.03);
  }

  update(dt) {
    const { world, combat, particles } = this.game;
    const step = new THREE.Vector3();
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life -= dt;
      p.vel.y -= p.gravity * dt;
      step.copy(p.vel).multiplyScalar(dt);
      const len = step.length();
      const pos = p.g.position;
      // Terrain : raycast voxel sur le pas de déplacement
      const hitDist = world.shotRaycast(pos, step.clone().divideScalar(len || 1), len);
      let dead = p.life <= 0;
      if (hitDist < len) {
        pos.addScaledVector(step, hitDist / len);
        dead = true;
      } else {
        pos.add(step);
        // Cibles
        const t = combat.queryPoint(pos, p.radius, p.team);
        if (t) {
          if (p.onImpact) { p.onImpact(pos.clone(), t); p.onImpact = null; dead = true; }
          else {
            const res = combat.hit(t, { damage: p.damage, from: pos, dir: p.vel, source: p.owner, kind: 'ranged' });
            if (res === 'parry') this._reflect(p, t);
            else dead = true;
          }
        }
      }
      p.halo.scale.setScalar(p.radius * (2 + Math.sin(performance.now() / 60) * 0.3));
      // Sort explosif : explose aussi contre le décor ou en fin de course
      if (dead && p.onImpact) { p.onImpact(pos.clone(), null); p.onImpact = null; }
      if (dead) {
        particles.burst(pos, { n: 7, color: p.color, speed: 2.5, up: 2, size: 0.1, life: 0.4 });
        this.game.scene.remove(p.g);
        p.halo.material.dispose();
        this.list.splice(i, 1);
      }
    }
  }
}
