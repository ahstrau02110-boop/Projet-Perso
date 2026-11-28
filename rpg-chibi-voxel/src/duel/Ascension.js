import * as THREE from 'three';
import { rollRewards } from '../data/rewards.js';
import { rng } from '../world/noise.js';
import { ARENA_BY_FLOOR } from './arenas.js';
import { rollInterludes } from '../data/interludes.js';

/*
  Ascension : une run = une suite de duels (1 contre 1). Entre deux duels, choix de
  récompense. États : intro → fight → (reward) → … → victory / defeat → over.
  makeOpponent(index) fournit l'adversaire de chaque étage (voir Game).
*/
export class Ascension {
  constructor(game, { floors = 8, makeOpponent }) {
    this.game = game;
    this.threat = game.save?.threat || 0;
    this.rand = rng((game.world.seed || 1) * 13 + 7);
    this.floors = floors;
    this.floor = 0;
    this.makeOpponent = makeOpponent;
    this.state = 'intro';
    this.timer = 1.2;
    this.stats = { time: 0, kills: 0, dealt: 0, taken: 0, rewards: [], wavesCleared: 0 };
    // Champs lus par le HUD et la fin de run
    this.waveNumber = 0;
    this.totalWaves = floors;
    this.ryo = 0; // monnaie de run 🪙
  }
  get hudText() {
    const o = this.opponent;
    return `Duel ${Math.min(this.floor + 1, this.floors)}/${this.floors} · ${this.ryo} 🪙${o?.alive ? ` · ${o.name}` : ''}`;
  }
  get guideTarget() { return null; }

  // Transition : fondu au noir, nouvelle arène, carte « VS », puis combat
  _intro() {
    const g = this.game;
    g.hud.fade(true);
    setTimeout(() => {
      g.setArena(ARENA_BY_FLOOR[this.floor % ARENA_BY_FLOOR.length]);
      this._startDuel();
      g.hud.fade(false);
      g.hud.versus(g.player.charDef?.name || 'Kaito', this.opponent, this.floor + 1, this.floors, g.world.name);
    }, 450);
    this.state = 'vs';
    this.timer = 3.2;
  }

  _startDuel() {
    const g = this.game;
    // Les combattants reprennent leurs positions face à face
    const p = g.player;
    p.position.set(0, 0.05, -5); p.velocity.set(0, 0, 0); p.facing = 0;
    this.opponent = this.makeOpponent(this.floor, this.threat);
    g.addMob(this.opponent);
    g.cam.target = this.opponent;
    g.hud.bossBar(this.opponent);
    g.player.posture?.reset();
    this.waveNumber = this.floor + 1;
    this.opponent.cooldown = 3.2; // n'attaque pas pendant la présentation
    g.audio?.sfx.gong();
  }

  update(dt) {
    const g = this.game;
    switch (this.state) {
      case 'intro':
        this.timer -= dt;
        if (this.timer <= 0) this._intro();
        break;
      case 'vs':
        this.timer -= dt;
        if (this.timer <= 0) { this.state = 'fight'; g.hud.callout('COMBATTEZ !', '#fff1c9'); }
        break;
      case 'fight':
        if (!this.opponent.alive) {
          this.stats.wavesCleared++;
          // Ryō gagnés : base + étage
          const gain = 20 + this.floor * 6;
          this.ryo += gain;
          g.cam.target = null;
          if (this.floor >= this.floors - 1) return this._victory();
          g.hud.callout('VICTOIRE DU DUEL', '#bdeed3');
          this.state = 'pre-reward';
          this.timer = 1.6;
        }
        break;
      case 'pre-reward':
        this.timer -= dt;
        if (this.timer <= 0) {
          this.state = 'reward';
          g.hud.showRewards(rollRewards(this.rand, g.player, 3), (r) => this._pick(r));
        }
        break;
      case 'victory': case 'defeat':
        this.timer -= dt;
        if (this.timer <= 0) this._summary(this.state === 'victory');
        break;
    }
  }

  _pick(r) {
    r.apply(this.game.player);
    this.stats.rewards.push(r);
    this.game.audio?.sfx.pickup();
    // Soin partiel entre les duels
    const v = this.game.player.vitals;
    v.heal(v.maxHp * 0.15);
    // Interlude : choix de la voie (repos, marchand, entraînement, événement)
    this.state = 'path';
    setTimeout(() => this.game.hud.showRewards(rollInterludes(this.rand), (c) => this._interlude(c), 'Choisis ta voie'), 250);
  }

  _interlude(c) {
    this.pendingSub = false;
    c.apply(this.game.player, this);
    if (!this.pendingSub) this._nextFloor();
  }
  // Second choix (marchand, événement)
  subChoice(cards) {
    this.pendingSub = true;
    setTimeout(() => this.game.hud.showRewards(cards, (c) => { c.apply(this.game.player, this); this.game.audio?.sfx.pickup(); this._nextFloor(); }, 'Que faire ?'), 250);
  }
  _nextFloor() {
    this.floor++;
    this.state = 'intro';
    this.timer = 0.6;
  }

  _victory() {
    const g = this.game;
    this.state = 'victory';
    g.hud.callout('ASCENSION ACCOMPLIE !', '#ffd25e');
    g.slowmo(0.3, 1.2);
    g.player.celebrate = true;
    g.audio?.sfx.victory();
    this.timer = 2.8;
  }
  defeat() {
    if (this.state === 'defeat' || this.state === 'victory' || this.state === 'over') return;
    this.state = 'defeat';
    this.timer = 2.0;
    this.game.hud.callout('K.O. ...', '#ff8fb1');
    this.game.audio?.sfx.defeat();
  }
  _summary(victory) {
    this.state = 'over';
    const petals = this.game.endRun({ victory, kills: this.stats.kills, waves: this.stats.wavesCleared, threat: this.threat });
    this.game.hud.showSummary({
      petals, victory, island: this.game.world.name, seed: this.game.world.seed, threat: this.threat,
      waves: this.stats.wavesCleared, totalWaves: this.floors, zone: Math.min(this.floor + 1, this.floors), ...this.stats,
    });
  }
}
