import { RELICS } from '../data/relics.js';

/*
  Dispatch des événements de combat vers les reliques possédées par le joueur.
  Événements : hit, finisher, parry, kill, perfectDodge, spell ; tick(dt) chaque frame.
*/
export class Relics {
  constructor(game) {
    this.game = game;
    this.state = {}; // état interne par relique (compteurs...)
  }
  emit(event, data = {}) {
    const g = this.game, p = g.player;
    const hook = 'on' + event[0].toUpperCase() + event.slice(1);
    for (const id of p.relics) {
      const r = RELICS[id];
      if (!r?.[hook]) continue;
      r[hook]({ game: g, player: p, fx: g.vfx, rand: Math.random, state: (this.state[id] ||= {}), level: p.relicLevels[id] || 1, ...data });
      g.hud.pulseRelic?.(id);
    }
    // Synergies actives (bonus cachés) : mêmes événements
    g.synergies?.emit(event, data);
  }
  tick(dt) {
    const g = this.game, p = g.player;
    for (const id of p.relics) RELICS[id]?.onTick?.({ game: g, player: p, fx: g.vfx, state: (this.state[id] ||= {}), level: p.relicLevels[id] || 1 }, dt);
  }
}
