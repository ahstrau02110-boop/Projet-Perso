import { Save } from '../systems/Save.js';
import { SHOP, STARTER, CHARACTERS } from '../data/unlocks.js';
import { WEAPONS } from '../data/weapons.js';
import { SPELLS } from '../data/spells.js';
import { RELICS } from '../data/relics.js';
import { STYLES } from '../data/styles.js';
import { RARITY } from '../data/rewards.js';

/*
  Menu principal (au-dessus de l'île qui tourne en fond) :
  Jouer (choix du personnage) · Dojo (déblocages avec les pétales) · Options · Profil.
*/
const DEFS = { weapon: WEAPONS, spell: SPELLS, relic: RELICS, style: STYLES, character: CHARACTERS };
const TYPE = { weapon: 'Arme', spell: 'Sort', relic: 'Relique', style: 'Style', character: 'Personnage' };

export function itemOf(key) {
  const [type, id] = key.split(':');
  return { type, id, def: DEFS[type][id] };
}

export class Menu {
  constructor(game) {
    this.game = game;
    this.el = document.getElementById('menu');
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      game.audio.unlock();
      game.audio.sfx.click();
      this._act(b.dataset.act, b.dataset.arg);
    });
    this.el.addEventListener('input', (e) => this._option(e.target));
    this.el.addEventListener('change', (e) => this._option(e.target));
    // Le premier geste débloque l'audio (musique du menu)
    addEventListener('pointerdown', () => game.audio.unlock(), { once: true });
  }
  get p() { return Save.profile; }
  unlocked(key) { return STARTER.has(key) || this.p.unlocked.includes(key); }

  show(view = 'main') { this.el.classList.remove('hidden'); this.view = view; this.render(); }
  hide() { this.el.classList.add('hidden'); }

  _act(act, arg) {
    const g = this.game;
    if (act === 'view') return this.show(arg);
    if (act === 'pick') {
      if (!this.unlocked(`character:${arg}`)) return;
      this.p.character = arg; Save.write(); return this.render();
    }
    if (act === 'play') { this.hide(); g.startRun(this.p.character); return; }
    if (act === 'buy') {
      const it = SHOP.find((s) => s.key === arg);
      if (!it || this.unlocked(arg) || this.p.petals < it.price) return;
      this.p.petals -= it.price;
      this.p.unlocked.push(arg);
      Save.write();
      g.audio.sfx.pickup();
      g.refreshUnlocks();
      return this.render();
    }
    if (act === 'reset') {
      const btn = this.el.querySelector('[data-act="reset"]');
      if (!btn.dataset.armed) { btn.dataset.armed = '1'; btn.textContent = 'Cliquer encore pour tout effacer'; return; }
      Save.reset().then(() => { g.refreshUnlocks(); this.render(); });
    }
  }

  _option(t) {
    const k = t.dataset.opt;
    if (!k) return;
    const o = this.p.options;
    o[k] = t.type === 'checkbox' ? t.checked : t.tagName === 'SELECT' ? t.value : parseFloat(t.value);
    this.game.applyOptions(o);
    Save.write();
  }

  render() {
    const p = this.p;
    const head = `<div class="mhead"><h1>Mollune</h1><span class="pill petals">🌸 ${p.petals}</span>${p.threat ? `<span class="pill">Menace ${p.threat}</span>` : ''}</div>`;
    let body = '';
    if (this.view === 'main') {
      const c = CHARACTERS[p.character];
      body = `<p class="tag">Ascension de duels martiaux · 8 adversaires, un seul vainqueur</p>
        <div class="mbtns">
          <button class="btn big" data-act="view" data-arg="play">▶ Jouer</button>
          <button class="btn alt" data-act="view" data-arg="dojo">🏯 Dojo</button>
          <button class="btn alt" data-act="view" data-arg="options">⚙️ Options</button>
          <button class="btn alt" data-act="view" data-arg="profile">📜 Profil</button>
        </div><p class="small">Personnage : ${c.icon} ${c.name}</p>`;
    } else if (this.view === 'play') {
      body = `<h2>Choisis ton combattant</h2><div class="chars">${Object.entries(CHARACTERS).map(([id, c]) => {
        const ok = this.unlocked(`character:${id}`);
        const price = SHOP.find((s) => s.key === `character:${id}`)?.price;
        return `<button class="ccard ${id === p.character ? 'sel' : ''} ${ok ? '' : 'locked'}" data-act="pick" data-arg="${id}">
          <span class="icon">${c.icon}</span><b>${c.name}</b><p>${c.desc}</p>${ok ? '' : `<span class="lock">🔒 Dojo · ${price} 🌸</span>`}</button>`;
      }).join('')}</div>
      <div class="mbtns row"><button class="btn alt" data-act="view" data-arg="main">← Retour</button><button class="btn big" data-act="play">Commencer la run</button></div>`;
    } else if (this.view === 'dojo') {
      body = `<h2>Dojo</h2><p class="small">Dépense tes pétales pour ajouter du contenu aux récompenses des runs.</p><div class="shop">${SHOP.map((s) => {
        const { type, def } = itemOf(s.key);
        const ok = this.unlocked(s.key);
        const can = !ok && p.petals >= s.price;
        return `<div class="sitem ${ok ? 'owned' : ''}" style="--rar:${RARITY[def.rarity]?.color || '#cfe3ff'}">
          <span class="icon">${def.icon}</span><div><b>${def.name}</b><span class="tr" style="--rar:${RARITY[def.rarity]?.color || '#cfe3ff'}">${TYPE[type]}</span><p>${def.desc}</p></div>
          ${ok ? '<span class="owned">Débloqué</span>' : `<button class="btn small ${can ? '' : 'off'}" data-act="buy" data-arg="${s.key}">${s.price} 🌸</button>`}</div>`;
      }).join('')}</div><div class="mbtns row"><button class="btn alt" data-act="view" data-arg="main">← Retour</button></div>`;
    } else if (this.view === 'options') {
      const o = p.options;
      const slider = (k, label, min = 0, max = 1, step = 0.05) => `<label>${label}<input type="range" data-opt="${k}" min="${min}" max="${max}" step="${step}" value="${o[k]}"></label>`;
      body = `<h2>Options</h2><div class="opts">
        ${slider('master', 'Volume général')}${slider('music', 'Musique')}${slider('sfx', 'Effets sonores')}
        ${slider('sensitivity', 'Sensibilité souris', 0.3, 2.5, 0.05)}
        <label class="chk"><input type="checkbox" data-opt="reducedFx" ${o.reducedFx ? 'checked' : ''}> Effets réduits <small>(pas de secousses, de lignes de vitesse ni d'arrêts sur image ; moins de particules et de flashs)</small></label>
        <label class="chk"><input type="checkbox" data-opt="showFps" ${o.showFps ? 'checked' : ''}> Afficher les FPS</label>
        <label>Qualité graphique<select data-opt="quality"><option value="normal" ${o.quality === 'normal' ? 'selected' : ''}>Normale</option><option value="basse" ${o.quality === 'basse' ? 'selected' : ''}>Basse (sans ombres, résolution 1x)</option></select></label>
      </div><div class="mbtns row"><button class="btn alt" data-act="view" data-arg="main">← Retour</button></div>`;
    } else if (this.view === 'profile') {
      const owned = SHOP.filter((s) => this.unlocked(s.key)).length;
      body = `<h2>Profil</h2><div class="stats">
        <div><span>Runs jouées</span><b>${p.runs}</b></div><div><span>Victoires</span><b>${p.wins}</b></div>
        <div><span>Menace actuelle</span><b>${p.threat}</b></div><div><span>Meilleure menace</span><b>${p.bestThreat}</b></div>
        <div><span>Ennemis vaincus</span><b>${p.kills}</b></div><div><span>Déblocages</span><b>${owned} / ${SHOP.length}</b></div></div>
        <p class="small">Crédits : animations et mannequins <i>Universal Animation Library</i> de Quaternius (CC0). Sons et musique générés en temps réel.</p>
        <div class="mbtns row"><button class="btn alt" data-act="view" data-arg="main">← Retour</button><button class="btn small off" data-act="reset">Effacer la progression</button></div>`;
    }
    this.el.innerHTML = `<div class="card mcard">${head}${body}</div>`;
  }
}
