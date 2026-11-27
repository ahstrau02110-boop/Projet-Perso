import * as THREE from 'three';
import { GUARD } from '../data/weapons.js';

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

  /*
    Applique un coup : dégâts (variance ±10 %, critique 10 %), recul, retours visuels.
    info = { damage, from, dir, source, kind: 'melee'|'ranged', knock }
  */
  hit(target, info) {
    if (!target.alive) return false;
    // Garde : contre parfait (renvoie 'parry', aucun dégât) ou blocage (dégâts réduits)
    const guard = target.tryGuard?.(info);
    if (guard === 'parry') {
      info.onParried?.(target);
      info.source?.stagger?.(1.2);
      return 'parry';
    }
    if (target.invuln > 0) return false;
    const crit = !guard && Math.random() < 0.1;
    // Garde : dégâts réduits ; cible étourdie (après un contre) : dégâts majorés
    const mult = (guard === 'block' ? GUARD.blockFactor : 1) * (target.state === 'stagger' ? 1.5 : 1);
    const dmg = Math.max(1, Math.round(info.damage * mult * (0.9 + Math.random() * 0.2) * (crit ? 1.75 : 1)));
    target.vitals.damage(dmg);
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
    g.particles.burst(at, { n: crit ? 14 : 8, color: crit ? '#ffd25e' : '#ffffff', speed: 3.5, up: 2.5, size: 0.1, life: 0.45 });
    // Arrêt sur image + secousse : on sent l'impact
    if (info.kind === 'melee') g.hitstop = Math.max(g.hitstop, crit ? 0.09 : 0.06);
    g.cam.shake(target === g.player ? 0.35 : crit ? 0.25 : 0.12);
    if (info.source?.vitals) info.source.vitals.combatTimer = 0;
    return true;
  }
}
