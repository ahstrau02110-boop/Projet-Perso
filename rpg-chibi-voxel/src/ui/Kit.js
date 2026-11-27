import { WEAPONS } from '../data/weapons.js';
import { SPELLS } from '../data/spells.js';
import { RELICS } from '../data/relics.js';
import { RARITY } from '../data/rewards.js';

/*
  UI de run compacte (en bas à droite) : arme (X), 3 emplacements de sorts (1-2-3) avec
  recharge circulaire et niveau, rangée de reliques. Info-bulles au survol (souris libre :
  pause, récompenses) et panneau détaillé sur Tab.
*/
const rar = (r) => RARITY[r]?.color || '#cfe3ff';

export class Kit {
  constructor(game) {
    this.game = game;
    this.el = document.getElementById('kit');
    this.tip = document.getElementById('tooltip');
    this.panel = document.getElementById('inventory');
    this.kiFill = document.querySelector('#ki .fill');
    this._sig = '';
    this.el.addEventListener('mousemove', (e) => {
      const t = e.target.closest('[data-tip]');
      if (!t) return this._hideTip();
      this.tip.innerHTML = t.dataset.tip;
      this.tip.style.left = `${e.clientX}px`;
      this.tip.style.top = `${e.clientY}px`;
      this.tip.classList.remove('hidden');
    });
    this.el.addEventListener('mouseleave', () => this._hideTip());
    addEventListener('keydown', (e) => {
      if (e.code !== 'Tab') return;
      e.preventDefault();
      this.panel.classList.toggle('hidden');
      this._renderPanel();
    });
  }
  _hideTip() { this.tip.classList.add('hidden'); }

  static tipHtml(name, rarity, type, desc, extra = '') {
    return `<b>${name}</b><span class="tr" style="--rar:${rar(rarity)}">${RARITY[rarity]?.label || ''} · ${type}</span><p>${desc}</p>${extra}`;
  }

  // Reconstruit les icônes quand l'inventaire change (signature)
  _render() {
    const p = this.game.player;
    const w = p.weapon;
    const spells = [0, 1, 2].map((i) => {
      const s = p.spells[i];
      if (!s) return `<div class="slot spell empty"><span class="key">${i + 1}</span></div>`;
      const d = SPELLS[s.id], L = d.levels[s.level - 1];
      const tip = Kit.tipHtml(d.name, d.rarity, `Sort niv. ${s.level}`, d.desc, `<small>${L.damage} dégâts · ${L.cost} ki · recharge ${L.cooldown}s</small>`);
      return `<div class="slot spell" data-i="${i}" data-tip="${tip.replace(/"/g, '&quot;')}" style="--rar:${rar(d.rarity)}">
        <span class="icon">${d.icon}</span><span class="cd"></span><span class="key">${i + 1}</span>
        <span class="lvl">${'●'.repeat(s.level)}${'○'.repeat(d.levels.length - s.level)}</span></div>`;
    }).join('');
    const wtip = Kit.tipHtml(w.name, w.rarity, 'Arme', w.desc, p.weapons.length > 1 ? '<small>X : arme suivante</small>' : '');
    const relics = p.relics.map((id) => {
      const r = RELICS[id];
      return `<div class="relic" data-id="${id}" style="--rar:${rar(r.rarity)}" data-tip="${Kit.tipHtml(r.name, r.rarity, 'Relique', r.desc).replace(/"/g, '&quot;')}">${r.icon}</div>`;
    }).join('');
    this.el.innerHTML = `<div class="relics">${relics}</div>
      <div class="row"><div class="slot weapon" style="--rar:${rar(w.rarity)}" data-tip="${wtip.replace(/"/g, '&quot;')}">
        <span class="icon">${w.icon}</span><span class="key">X</span>${p.weapons.length > 1 ? `<span class="lvl">${p.weapons.length}</span>` : ''}</div>${spells}</div>`;
  }

  _renderPanel() {
    if (this.panel.classList.contains('hidden')) return;
    const p = this.game.player;
    const item = (icon, name, rarity, type, desc) => `<div class="it" style="--rar:${rar(rarity)}"><span class="icon">${icon}</span><div>${Kit.tipHtml(name, rarity, type, desc)}</div></div>`;
    const ws = p.weapons.map((id) => { const w = WEAPONS[id]; return item(w.icon, w.name + (w === p.weapon ? ' (en main)' : ''), w.rarity, 'Arme', w.desc); }).join('');
    const ss = p.spells.map((s) => { const d = SPELLS[s.id]; return item(d.icon, `${d.name} — niv. ${s.level}`, d.rarity, 'Sort', d.desc); }).join('') || '<i>Aucun sort</i>';
    const rs = p.relics.map((id) => { const r = RELICS[id]; return item(r.icon, r.name, r.rarity, 'Relique', r.desc); }).join('') || '<i>Aucune relique</i>';
    this.panel.innerHTML = `<div class="card inv"><h2>Inventaire</h2><h3>Armes</h3>${ws}<h3>Sorts</h3>${ss}<h3>Reliques</h3>${rs}<small>Tab pour fermer</small></div>`;
  }

  flashSlot(i) {
    const el = this.el.querySelector(`.spell[data-i="${i}"]`);
    if (!el) return;
    el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope');
  }
  pulseRelic(id) {
    const el = this.el.querySelector(`.relic[data-id="${id}"]`);
    if (!el) return;
    el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse');
  }

  update() {
    const p = this.game.player;
    const sig = [p.weapon.id, p.weapons.length, ...p.spells.map((s) => s.id + s.level), ...p.relics].join('|');
    if (sig !== this._sig) { this._sig = sig; this._render(); this._renderPanel(); }
    // Recharge des sorts (disque) et disponibilité selon le ki
    p.spells.forEach((s, i) => {
      const el = this.el.querySelector(`.spell[data-i="${i}"]`);
      if (!el) return;
      const L = SPELLS[s.id].levels[s.level - 1];
      el.querySelector('.cd').style.setProperty('--p', s.cd > 0 ? (s.cd / (s.max || 1)) : 0);
      el.classList.toggle('noki', p.ki < L.cost);
    });
    this.kiFill.style.width = `${(p.ki / p.kiMax) * 100}%`;
  }
}
