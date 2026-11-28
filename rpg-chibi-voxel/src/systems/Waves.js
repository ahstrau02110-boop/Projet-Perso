import * as THREE from 'three';
import { BESTIARY, MINIBOSS, ARCHETYPES } from '../data/mobs.js';
import { Mob } from '../entities/Mob.js';

/*
  Combat d'une zone : `count` vagues composées avec un budget croissant (coût par archétype),
  mobs qui apparaissent sur le pourtour de l'arène loin du joueur.
  boss : 'mini' (mini-boss + escorte sur la dernière vague) ou 'final' (boss de fin de run).
  Callbacks : onWaveCleared(index, isLast).
*/
export class Waves {
  constructor(game, zone, { rand, onWaveCleared }) {
    this.game = game;
    this.zone = zone;
    this.arena = zone.arena;
    this.biome = game.world.gen.island.biome;
    this.r = rand;
    this.onWaveCleared = onWaveCleared;
    this.wave = 0; // index local dans la zone
    this.queue = [];
    this.spawnT = 0;
    this.boss = null;
    this.running = false;
  }

  // Composition : pioche dans le bestiaire du biome tant qu'il reste du budget
  compose(i) {
    const z = this.zone;
    const list = BESTIARY[this.biome];
    const level = z.level;
    const out = [];
    let budget = z.budget + i * 2;
    const last = i === z.count - 1;
    if (last && z.boss === 'mini') {
      out.push({ variant: MINIBOSS[this.biome], level, boss: true });
      budget *= 0.5;
    }
    if (last && z.boss === 'final') {
      const v = MINIBOSS[this.biome];
      out.push({ variant: { ...v, name: `${v.name} Suprême` }, level: level + 0.5, boss: true, scale: 1.7, hpMult: 1.5, final: true });
      budget *= 0.35;
    }
    let guard = 0;
    while (budget > 0 && guard++ < 60) {
      const v = list[Math.floor(this.r() * list.length)];
      const A = ARCHETYPES[v.archetype];
      if (A.cost > budget + 1) continue;
      for (let k = 0; k < (A.group || 1); k++) out.push({ variant: v, level });
      budget -= A.cost;
    }
    return out;
  }

  startWave() {
    this.queue = this.compose(this.wave);
    this.spawnT = 0.6;
    this.running = true;
    const boss = this.queue.find((q) => q.boss);
    const g = this.game;
    if (boss) g.audio?.sfx.roar(); else g.audio?.sfx.gong();
    if (boss) g.hud.callout(this.zone.boss === 'final' ? `BOSS : ${boss.variant.name}` : `MINI-BOSS : ${boss.variant.name}`, '#ff8fb1');
    else g.hud.callout(`VAGUE ${g.run.waveNumber}`, '#fffaf3');
  }

  // Point d'apparition : dans l'arène, à plus de 6 m du joueur, hors de l'eau
  _spawnPoint() {
    const { world, player } = this.game;
    const a = this.arena;
    for (let tries = 0; tries < 30; tries++) {
      const ang = this.r() * Math.PI * 2;
      const d = a.r * (0.35 + this.r() * 0.6);
      const x = Math.floor(a.x + Math.cos(ang) * d), z = Math.floor(a.z + Math.sin(ang) * d);
      if (Math.hypot(x - player.position.x, z - player.position.z) < 6) continue;
      const y = world.surfaceY(x, z);
      if (y <= 23 || Math.abs(y - (a.level + 1)) > 3) continue;
      return new THREE.Vector3(x + 0.5, y, z + 0.5);
    }
    return new THREE.Vector3(a.x + 0.5, a.level + 1, a.z + 0.5);
  }

  get remaining() { return this.queue.length + this.game.mobs.filter((m) => m.alive).length; }

  update(dt) {
    if (!this.running) return;
    const g = this.game;
    if (this.queue.length) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        const q = this.queue.shift();
        const mob = new Mob(g, q.variant, this._spawnPoint(), { level: q.level, boss: q.boss, scale: q.scale, hpMult: q.hpMult, final: q.final });
        g.addMob(mob);
        if (q.boss) { this.boss = mob; g.hud.bossBar(mob); }
        this.spawnT = q.variant.archetype === 'swarm' ? 0.15 : 0.45;
      }
    } else if (!g.mobs.some((m) => m.alive)) {
      this.running = false;
      const last = this.wave === this.zone.count - 1;
      this.wave++;
      this.onWaveCleared(this.wave - 1, last);
    }
  }
}
