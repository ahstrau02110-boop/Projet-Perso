import * as THREE from 'three';
import { GUARD } from '../data/weapons.js';
import { POSTURE } from '../duel/Posture.js';

/*
  Registre des entités combattantes + résolution des coups.
  Une cible expose : position (pieds), radius, height, team, vitals, alive,
  et onHit(info) pour sa réaction (recul, flash, expression...).
  Hurtbox = cylindre vertical ; hitbox de mêlée = sphère ; projectile = sphère.
*/
export class Combat {
  constructor(game) {
    this.game = game;
    this.targets = new Set();
  }
  add(t) { this.targets.add(t); }
  remove(t) { this.targets.delete(t); }

  // Sphère (c, r) contre cylindre de la cible
  static overlap(t, c, r) {
    const dx = c.x - t.position.x, dz = c.z - t.position.z;
    const rr = r + t.radius;
    if (dx * dx + dz * dz > rr * rr) return false;
    return c.y + r >= t.position.y && c.y - r <= t.position.y + t.height;
  }

  // Toutes les cibles ennemies touchées par une sphère
  querySphere(c, r, team) {
    const out = [];
    for (const t of this.targets) if (t.alive && t.team !== team && Combat.overlap(t, c, r)) out.push(t);
    return out;
  }
  queryPoint(c, r, team) {
    for (const t of this.targets) if (t.alive && t.team !== team && Combat.overlap(t, c, r)) return t;
    return null;
  }

  // Dégâts de zone autour de pos (ennemis de la source) ; renvoie les cibles touchées
  area(pos, radius, damage, source, info = {}) {
    const hits = this.querySphere(pos.clone().setY(pos.y + 0.6), radius, source.team);
    for (const t of hits) {
      const dir = t.position.clone().sub(pos).setY(0);
      this.hit(t, { damage, source, from: pos, dir: dir.lengthSq() > 1e-4 ? dir.normalize() : null, kind: 'spell', ...info });
    }
    return hits;
  }

  /*
    Applique un coup : dégâts (variance ±10 %, critique 10 %), recul, retours visuels.
    info = { damage, from, dir, source, kind: 'melee'|'ranged', knock }
  */
  hit(target, info) {
    if (!target.alive) return false;
    // Garde : contre parfait (renvoie 'parry', aucun dégât) ou blocage (dégâts réduits)
    // Coup imparable (signalé en rouge) : ni garde ni contre, il faut esquiver
    const guard = info.unblockable ? null : target.tryGuard?.(info);
    if (guard === 'parry') {
      info.onParried?.(target);
      // L'attaquant contré perd l'équilibre (posture) ; brisé = étourdi
      if (info.source?.posture) {
        if (info.source.posture.add(POSTURE.parried)) info.source.onPostureBreak?.();
        else info.source.stagger?.(info.source.duelist ? 0.6 : 1.2);
      } else info.source?.stagger?.(1.2);
      return 'parry';
    }
    if (target.invuln > 0) {
      // Esquive parfaite : coup évité pendant l'invulnérabilité d'une esquive
      if (target.roll && !target.roll.perfect) {
        target.roll.perfect = true;
        this.game.hud.callout('ESQUIVE PARFAITE', '#cfe9ff');
        this.game.slowmo(0.4, 0.3);
        this.game.relics?.emit('perfectDodge', {});
      }
      return false;
    }
    const status = info.kind === 'status';
    const critChance = 0.1 + (info.source?.stats?.crit || 0);
    const crit = !guard && !status && Math.random() < critChance;
    // Garde : dégâts réduits ; cible étourdie (après un contre) : dégâts majorés
    // Synergie Zéro absolu : ennemis gelés plus fragiles
    const frozen = target.status?.freeze && this.game.player.syn?.zeroAbsolu ? 1.6 : 1;
    const mult = (guard === 'block' ? GUARD.blockFactor : 1) * (target.state === 'stagger' ? 1.5 : 1) * frozen;
    const dmg = Math.max(1, Math.round(info.damage * mult * (0.9 + Math.random() * 0.2) * (crit ? 1.75 : 1)));
    target.vitals.damage(dmg);
    // Posture : encaisser ou bloquer déséquilibre ; coups lourds bien plus
    if (target.posture && info.kind !== 'status') {
      const k = (guard === 'block' ? POSTURE.block : POSTURE.hit) * (info.finisher || info.heavy ? POSTURE.heavy : 1);
      const base = guard === 'block' ? info.damage : dmg;
      if (target.posture.add(base * k * (info.postureMult || 1))) target.onPostureBreak?.();
    }
    const dir = info.dir ? new THREE.Vector3(info.dir.x, 0, info.dir.z) : new THREE.Vector3();
    if (dir.lengthSq() < 1e-6 && info.from) dir.subVectors(target.position, info.from).setY(0);
    if (dir.lengthSq() > 1e-6) dir.normalize();
    // Statistiques de run
    const run = this.game.run;
    if (run) {
      if (target === this.game.player) run.stats.taken += dmg;
      else if (info.source === this.game.player) run.stats.dealt += dmg;
    }
    target.onHit?.({ ...info, damage: dmg, crit, dir, blocked: guard === 'block' });

    const g = this.game;
    const at = target.position.clone();
    at.y += target.height * 0.7;
    g.hud.damageNumber(at, dmg, { crit, toPlayer: target === g.player });
    if (!status) {
      if (target === g.player) g.audio?.sfx.hurt();
      else g.audio?.sfx.hit(dmg >= 20 || !!info.finisher, crit);
    }
    if (!status) g.particles.burst(at, { n: crit ? 14 : 8, color: crit ? '#ffd25e' : '#ffffff', speed: 3.5, up: 2.5, size: 0.1, life: 0.45 });
    // Arrêt sur image + secousse : on sent l'impact
    if (info.kind === 'melee') g.hitstop = Math.max(g.hitstop, crit ? 0.09 : 0.06);
    if (!status) g.cam.shake(target === g.player ? 0.35 : crit ? 0.25 : 0.12);
    if (info.source?.vitals) info.source.vitals.combatTimer = 0;

    // Coups du joueur : jauge de ki + événements de reliques
    const p = g.player;
    if (info.source === p && target !== p) {
      if (info.kind === 'melee') p.gainKi?.(info.finisher ? 'finisher' : 'hit');
      if (info.kind === 'melee' || info.kind === 'spell' || info.kind === 'ranged') {
        g.relics?.emit('hit', { target, damage: dmg, info });
        if (info.finisher) g.relics?.emit('finisher', { target, damage: dmg });
      }
      if (!target.alive) g.relics?.emit('kill', { target });
    }
    return true;
  }
}
