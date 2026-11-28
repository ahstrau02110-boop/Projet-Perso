import { SYNERGIES } from '../data/synergies.js';

/*
  Vérifie les synergies après chaque changement d'inventaire ou de style, active les
  drapeaux player.syn[id], annonce les nouvelles découvertes et relaie les événements.
*/
export class Synergies {
  constructor(game) {
    this.game = game;
    this.discovered = new Set();
  }
  _ok(req, p) {
    const has = (list, arr) => !list || list.every((x) => arr.includes(x));
    if (!has(req.relics, p.relics) || !has(req.weapons, p.weapons)) return false;
    if (req.spells && !req.spells.every((id) => p.spells.some((s) => s.id === id))) return false;
    if (req.weaponsAny && !req.weaponsAny.some((w) => p.weapons.includes(w))) return false;
    if (req.style && p.style !== req.style) return false;
    return true;
  }
  refresh() {
    const p = this.game.player;
    for (const [id, s] of Object.entries(SYNERGIES)) {
      const on = this._ok(s.req, p);
      if (on && !p.syn[id]) {
        if (!this.discovered.has(id)) {
          this.discovered.add(id);
          this.game.hud.callout(`SYNERGIE : ${s.name}`, '#d3b5ff');
          this.game.vfx?.blast(p.position, 2.5, '#d3b5ff');
          this.game.audio?.sfx.synergy();
        }
      }
      p.syn[id] = on;
    }
  }
  emit(event, data = {}) {
    const g = this.game, p = g.player;
    const hook = 'on' + event[0].toUpperCase() + event.slice(1);
    for (const [id, s] of Object.entries(SYNERGIES)) {
      if (p.syn[id] && s[hook]) s[hook]({ game: g, player: p, fx: g.vfx, ...data });
    }
  }
}
