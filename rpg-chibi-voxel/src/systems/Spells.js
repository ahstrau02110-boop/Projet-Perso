import * as THREE from 'three';
import { SPELLS } from '../data/spells.js';

/*
  Lancement et effets des sorts. Le sort part au marqueur `release` de l'animation de
  lancer (couche haut du corps : on peut lancer en courant).
*/
export class Spells {
  constructor(game) {
    this.game = game;
    this.waves = []; // ondes d'énergie en déplacement
    this.pending = []; // sorts en attente du marqueur release
  }

  // Tente de lancer le sort de l'emplacement `slot` ; renvoie true si lancé
  cast(player, slot) {
    const s = player.spells[slot];
    if (!s || s.cd > 0) return false;
    const def = SPELLS[s.id], L = def.levels[s.level - 1];
    const cost = L.cost * player.stats.spellCostMult;
    if (player.ki < cost) { this.game.hud.flashSlot(slot, 'ki'); return false; }
    player.ki -= cost;
    s.cd = L.cooldown * player.stats.cooldownMult;
    s.max = s.cd;
    const f = this.game.cam.forward();
    player.facing = Math.atan2(f.x, f.z);
    const h = player.char.anim.play(def.anim);
    this.pending.push({ h, s, def, L, player });
    this.game.relics?.emit('spell', { spell: def });
    return true;
  }

  update(dt) {
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const c = this.pending[i];
      if (c.h.cancelled) { this.pending.splice(i, 1); continue; }
      if (c.h.passed('release')) { this.pending.splice(i, 1); this._effect(c); }
    }
    for (let i = this.waves.length - 1; i >= 0; i--) if (this._updateWave(this.waves[i], dt)) this.waves.splice(i, 1);
  }

  _effect({ def, L, player }) {
    const g = this.game;
    const mult = player.stats.spellMult;
    const hand = player.char.socket('hand_r').getWorldPosition(new THREE.Vector3());
    const fwd = new THREE.Vector3(Math.sin(player.facing), 0, Math.cos(player.facing));
    switch (def.id) {
      case 'boule': {
        const target = g.cam.aimPoint(50);
        g.projectiles.spawn({
          from: hand, dir: target.sub(hand), speed: 18, gravity: 1, damage: 0, team: 'player', color: def.color, radius: 0.32, owner: player,
          onImpact: (pos, hitTarget) => this._fireballBlast(pos, L, mult, player, player.stats.bounces, hitTarget),
        });
        break;
      }
      case 'onde': {
        // Arc lumineux qui avance, traverse et repousse les ennemis
        const mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(L.width / 2, L.width / 2, 1.2, 24, 1, true, -0.9, 1.8),
          new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.6, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
        );
        const pos = player.position.clone().addScaledVector(fwd, 0.6); pos.y += 0.9;
        mesh.position.copy(pos);
        mesh.rotation.y = player.facing;
        g.scene.add(mesh);
        this.waves.push({ mesh, pos, dir: fwd.clone(), dist: 0, L, mult, player, hits: new Set() });
        g.cam.kick(4);
        g.audio?.sfx.wave();
        break;
      }
      case 'eclair': {
        // Cible : ennemi le plus proche du centre de visée, puis rebonds
        const tgt = this._aimTarget(player, L.range);
        if (!tgt) { g.vfx.bolt(hand, hand.clone().addScaledVector(fwd, 6), def.color); break; }
        let from = hand, cur = tgt;
        const hit = new Set();
        for (let i = 0; i <= L.chains && cur; i++) {
          const to = cur.position.clone(); to.y += cur.height * 0.6;
          g.vfx.bolt(from, to, def.color);
          g.combat.hit(cur, { damage: L.damage * mult, source: player, kind: 'spell', dir: to.clone().sub(from).setY(0).normalize(), from });
          cur.addStatus?.('stun', { t: L.stun });
          hit.add(cur);
          from = to;
          cur = this._nearest(cur.position, 6, hit, player);
        }
        g.cam.shake(0.12);
        g.audio?.sfx.bolt();
        break;
      }
      case 'glace': {
        g.audio?.sfx.ice();
        // Éventail de pics de glace devant soi
        const origin = player.position.clone();
        const steps = Math.round(L.range / 0.9);
        for (let i = 1; i <= steps; i++) {
          for (const a of [-0.45, 0, 0.45]) {
            const d = new THREE.Vector3(Math.sin(player.facing + a * (i / steps)), 0, Math.cos(player.facing + a * (i / steps)));
            const p = origin.clone().addScaledVector(d, i * 0.9);
            p.y = g.world.groundHeight(p.x, p.z);
            if (p.y > -Infinity) setTimeout(() => g.vfx.iceSpike(p, 0.9 + i * 0.08), i * 35);
          }
        }
        for (const m of g.mobs) {
          if (!m.alive) continue;
          const v = m.position.clone().sub(origin); v.y = 0;
          const d = v.length();
          if (d > L.range + m.radius || d < 0.01) continue;
          if (v.normalize().dot(fwd) < 0.55) continue; // cône d'environ 110°
          g.combat.hit(m, { damage: L.damage * mult, source: player, kind: 'spell', dir: v, from: origin });
          m.addStatus?.('slow', { t: L.slowTime, f: L.slow });
          if (L.freeze) m.addStatus?.('freeze', { t: L.freeze });
        }
        break;
      }
    }
  }

  // Explosion de la boule de feu (+ rebonds éventuels vers un autre ennemi)
  _fireballBlast(pos, L, mult, player, bounces, hitTarget) {
    const g = this.game;
    g.vfx.blast(pos, L.radius, '#ff8f4a');
    g.audio?.sfx.fire();
    g.cam.shake(0.12);
    const hits = g.combat.area(pos, L.radius, L.damage * mult, player, { kind: 'spell' });
    if (L.burn) for (const m of hits) m.addStatus?.('burn', { t: 3, dps: L.burn });
    if (bounces > 0) {
      const next = this._nearest(pos, 10, new Set(hitTarget ? [hitTarget] : []), player);
      if (next) {
        const to = next.position.clone(); to.y += next.height * 0.6;
        const from = pos.clone(); from.y += 0.4;
        g.projectiles.spawn({
          from, dir: to.sub(from), speed: 16, gravity: 0, damage: 0, team: 'player', color: '#ff8f4a', radius: 0.28, owner: player,
          onImpact: (p2, t2) => this._fireballBlast(p2, L, mult, player, bounces - 1, t2),
        });
      }
    }
  }

  _updateWave(w, dt) {
    const g = this.game;
    const step = 14 * dt;
    w.dist += step;
    w.pos.addScaledVector(w.dir, step);
    w.mesh.position.copy(w.pos);
    w.mesh.material.opacity = 0.6 * (1 - w.dist / w.L.range);
    for (const m of g.mobs) {
      if (!m.alive || w.hits.has(m)) continue;
      const v = m.position.clone().sub(w.pos); v.y = 0;
      const along = v.dot(w.dir), side = Math.abs(v.x * w.dir.z - v.z * w.dir.x);
      if (Math.abs(along) < 0.8 && side < w.L.width / 2 + m.radius) {
        w.hits.add(m);
        g.combat.hit(m, { damage: w.L.damage * w.mult, source: w.player, kind: 'spell', dir: w.dir.clone(), from: w.pos, knock: w.L.knock });
        m.velocity?.addScaledVector(w.dir, w.L.knock);
      }
    }
    if (w.dist >= w.L.range) {
      g.scene.remove(w.mesh);
      w.mesh.geometry.dispose(); w.mesh.material.dispose();
      return true;
    }
    return false;
  }

  _aimTarget(player, range) {
    const f = this.game.cam.forward();
    let best = null, bs = Infinity;
    for (const m of this.game.mobs) {
      if (!m.alive) continue;
      const v = m.position.clone().sub(player.position); v.y = 0;
      const d = v.length();
      if (d > range) continue;
      const ang = Math.acos(Math.max(-1, Math.min(1, v.normalize().dot(f))));
      if (ang > 0.7) continue;
      const sc = ang * 6 + d * 0.3;
      if (sc < bs) { bs = sc; best = m; }
    }
    return best;
  }

  _nearest(pos, range, exclude, player) {
    let best = null, bd = range;
    for (const m of this.game.mobs) {
      if (!m.alive || exclude.has(m) || m.team === player.team) continue;
      const d = m.position.distanceTo(pos);
      if (d < bd) { bd = d; best = m; }
    }
    return best;
  }
}
