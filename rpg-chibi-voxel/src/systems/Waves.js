import * as THREE from 'three';
import { BESTIARY, MINIBOSS, ARCHETYPES } from '../data/mobs.js';
import { Mob } from '../entities/Mob.js';
import { rng } from '../world/noise.js';

/*
  Directeur de vagues sur une arène : compose chaque vague avec un budget croissant
  (coût par archétype), fait apparaître les mobs en cercle autour de l'arène, loin du joueur,
  puis enchaîne après une courte pause. Toutes les `bossEvery` vagues : mini-boss + escorte.
*/
export class Waves {
  constructor(game, arena, biome, { seed = 1, bossEvery = 3 } = {}) {
    this.game = game;
    this.arena = arena;
    this.biome = biome;
    this.r = rng(seed);
    this.bossEvery = bossEvery;
    this.wave = 0;
    this.queue = [];
    this.spawnT = 0;
    this.pause = 2.5;
    this.active = false;
    this.boss = null;
  }

  start() { this.active = true; this.pause = 2; }

  // Composition : on pioche dans le bestiaire du biome tant qu'il reste du budget
  compose(n) {
    const list = BESTIARY[this.biome];
    const level = 1 + Math.floor((n - 1) / 2);
    const out = [];
    let budget = 3 + n * 2.5;
    if (n % this.bossEvery === 0) {
      out.push({ variant: MINIBOSS[this.biome], level, boss: true });
      budget = n * 1.2;
    }
    let guard = 0;
    while (budget > 0 && guard++ < 50) {
      const v = list[Math.floor(this.r() * list.length)];
      const A = ARCHETYPES[v.archetype];
      if (A.cost > budget + 1) continue;
      for (let i = 0; i < (A.group || 1); i++) out.push({ variant: v, level });
      budget -= A.cost;
    }
    return out;
  }

  next() {
    this.wave++;
    this.cleared = false;
    this.queue = this.compose(this.wave);
    this.spawnT = 0.3;
    const boss = this.queue.find((q) => q.boss);
    if (boss) this.game.hud.callout(`MINI-BOSS : ${boss.variant.name}`, '#ff8fb1');
    else this.game.hud.callout(`VAGUE ${this.wave}`, '#fffaf3');
  }

  // Point d'apparition : sur le pourtour de l'arène, à plus de 6 m du joueur
  _spawnPoint() {
    const { world, player } = this.game;
    const a = this.arena;
    for (let tries = 0; tries < 20; tries++) {
      const ang = this.r() * Math.PI * 2;
      const d = a.r * (0.6 + this.r() * 0.5);
      const x = Math.floor(a.x + Math.cos(ang) * d), z = Math.floor(a.z + Math.sin(ang) * d);
      if (Math.hypot(x - player.position.x, z - player.position.z) < 6) continue;
      const y = world.surfaceY(x, z);
      if (y <= 23) continue; // pas dans l'eau
      return new THREE.Vector3(x + 0.5, y, z + 0.5);
    }
    return new THREE.Vector3(a.x + 0.5, a.level + 1, a.z + 0.5);
  }

  get remaining() { return this.queue.length + this.game.mobs.filter((m) => m.alive).length; }

  update(dt) {
    if (!this.active) return;
    const g = this.game;
    if (this.queue.length) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        const q = this.queue.shift();
        const mob = new Mob(g, q.variant, this._spawnPoint(), { level: q.level, boss: q.boss });
        g.addMob(mob);
        if (q.boss) { this.boss = mob; g.hud.bossBar(mob); }
        this.spawnT = q.variant.archetype === 'swarm' ? 0.15 : 0.45;
      }
    } else if (!g.mobs.some((m) => m.alive)) {
      if (this.wave > 0 && !this.cleared) { this.cleared = true; g.hud.callout('VAGUE TERMINÉE !', '#bdeed3'); }
      this.pause -= dt;
      if (this.pause <= 0) { this.pause = 3; this.next(); }
    }
  }
}
