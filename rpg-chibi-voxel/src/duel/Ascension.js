import * as THREE from 'three';
import { rollRewards } from '../data/rewards.js';
import { rng } from '../world/noise.js';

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
  }
  get hudText() {
    const o = this.opponent;
    return `Duel ${Math.min(this.floor + 1, this.floors)}/${this.floors}${o?.alive ? ` · ${o.name}` : ''}`;
  }
  get guideTarget() { return null; }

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
    g.hud.callout(this.opponent.title ? `${this.opponent.title}` : `DUEL ${this.floor + 1}`, '#fff1c9');
    g.audio?.sfx.gong();
    this.state = 'fight';
  }

  update(dt) {
    const g = this.game;
    switch (this.state) {
      case 'intro':
        this.timer -= dt;
        if (this.timer <= 0) this._startDuel();
        break;
      case 'fight':
        if (!this.opponent.alive) {
          this.stats.wavesCleared++;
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
    v.heal(v.maxHp * 0.25);
    this.floor++;
    this.state = 'intro';
    this.timer = 1.0;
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
