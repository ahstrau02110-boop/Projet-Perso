import * as THREE from 'three';
import { BIOME_NAMES } from '../world/generator.js';
import { RARITY, TYPE_LABEL } from '../data/rewards.js';
import { Kit } from './Kit.js';

/*
  HUD : barres en pilules (vie / endurance), réticule, chiffres de dégâts projetés en 3D,
  flash rouge quand on est touché, biome, FPS, debug (F3), écran pause + distance de vue.
*/
export class Hud {
  constructor(game) {
    this.game = game;
    this.fps = document.getElementById('fps');
    this.biome = document.getElementById('biome');
    this.debug = document.getElementById('debug');
    this.start = document.getElementById('start');
    this.hpFill = document.querySelector('#hp .fill');
    this.hpText = document.querySelector('#hp .txt');
    this.stFill = document.querySelector('#stamina .fill');
    this.stBar = document.getElementById('stamina');
    this.vignette = document.getElementById('vignette');
    this.ko = document.getElementById('ko');
    this.layer = document.getElementById('numbers');
    this.numbers = [];
    this.kit = new Kit(game);
    this.bars = new Map(); // mob -> élément barre de vie
    this.bossEl = document.getElementById('boss');
    this.ppEl = document.getElementById('pposture');
    this.execEl = document.getElementById('execute');
    this.waveEl = document.getElementById('wave');
    this.start.addEventListener('click', () => { game.audio.unlock(); game.input.requestLock(); });

    this.loadEl = document.getElementById('loading');
    this.loadFill = document.querySelector('#loading .fill');
    this.calloutEl = document.getElementById('callout');
    this.speedlines = document.getElementById('speedlines');

    game.input.onLockChange = (locked) => {
      game.paused = !locked;
      // Menu ou écrans modaux (récompenses, bilan) : pas d'écran pause par-dessus
      if (game.modal || game.mode !== 'run') return;
      this.start.classList.toggle('hidden', locked);
      this.start.querySelector('p').textContent = 'Cliquer pour reprendre';
    };
    this.rewardEl = document.getElementById('reward');
    this.summaryEl = document.getElementById('summary');
    this.guideEl = document.getElementById('guide');
    this.start.classList.add('hidden'); // l'écran de pause n'apparaît qu'en run
    this.hudEl = document.getElementById('hud');
    this.hudEl.classList.add('menu');
    // Touches 1/2/3 pour choisir une récompense
    addEventListener('keydown', (e) => {
      if (!this._rewardCb) return;
      const i = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Numpad1', 'Numpad2', 'Numpad3', 'Numpad4'].indexOf(e.code) % 4;
      if (i >= 0 && this._choices[i] && !this._choices[i].disabled) this._choose(this._choices[i]);
    });
    this._t = 0;
    this._biome = -1;
    this._v = new THREE.Vector3();
  }
  // Barre de chargement de l'île (masquée une fois tous les chunks prêts)
  loading(p) {
    if (this._loaded) return;
    this.loadFill.style.width = `${Math.round(p * 100)}%`;
    if (p >= 1) { this._loaded = true; this.loadEl.classList.add('hidden'); }
  }
  // Annonce centrale façon manga (« CONTRE ! », « FINISH ! »)
  callout(text, color = '#ffd25e') {
    const el = this.calloutEl;
    el.textContent = text;
    el.style.color = color;
    el.classList.remove('pop');
    void el.offsetWidth; // relance l'animation CSS
    el.classList.add('pop');
  }
  // Lignes de vitesse radiales (finisher, contre parfait)
  // Fondu au noir (transitions entre arènes)
  fade(on) { document.getElementById('fade').classList.toggle('on', on); }

  // Carte de présentation du duel
  versus(playerName, foe, floor, floors, arena) {
    const el = document.getElementById('versus');
    el.querySelector('.left b').textContent = playerName;
    el.querySelector('.right b').textContent = foe.title || foe.name;
    el.querySelector('.right i').textContent = foe.duelist?.style || '';
    el.querySelector('.mid').textContent = `Duel ${floor} / ${floors} · ${arena}`;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }

  enterRun() { this.hudEl.classList.remove('menu'); }

  speedBurst(duration = 0.35) {
    if (this.game.reducedFx) return;
    const el = this.speedlines;
    el.style.transition = 'none';
    el.style.opacity = 1;
    clearTimeout(this._sl);
    this._sl = setTimeout(() => { el.style.transition = 'opacity 0.3s'; el.style.opacity = 0; }, duration * 1000);
  }
  // Petite barre de vie en pilule au-dessus d'un mob (visible quand blessé)
  mobBar(m) {
    if (m.isBoss || m.duelist) return;
    const el = document.createElement('div');
    el.className = 'mobbar';
    el.innerHTML = '<div class="fill"></div>';
    this.layer.appendChild(el);
    this.bars.set(m, el);
  }
  removeMobBar(m) {
    this.bars.get(m)?.remove();
    this.bars.delete(m);
    if (m === this.boss) { this.boss = null; this.bossEl.classList.add('hidden'); }
  }
  // Grande barre du mini-boss en haut de l'écran
  bossBar(m) {
    this.boss = m;
    this.bossEl.querySelector('.name').textContent = m.title || m.name;
    this.bossEl.classList.toggle('final', !!m.final);
    this.bossEl.classList.remove('hidden');
  }
  // ---------- Écran de récompenses ----------
  showRewards(choices, cb, title = 'Choisis une récompense') {
    this.rewardEl.querySelector('h2').textContent = title;
    const g = this.game;
    g.modal = true;
    document.exitPointerLock?.();
    this._choices = choices;
    this._rewardCb = cb;
    const list = this.rewardEl.querySelector('.cards');
    list.innerHTML = '';
    choices.forEach((r, i) => {
      const rar = RARITY[r.rarity];
      const el = document.createElement('button');
      el.className = `rcard ${r.rarity}`;
      el.style.setProperty('--rar', rar.color);
      el.innerHTML = `<span class="key">${i + 1}</span><span class="icon">${r.icon}</span>
        <b>${r.name}</b><span class="rar">${rar.label} · ${TYPE_LABEL[r.type]}</span><p>${r.desc}</p>`;
      if (r.disabled) el.classList.add('off');
      el.addEventListener('click', () => { if (!r.disabled) this._choose(r); });
      list.appendChild(el);
    });
    this.rewardEl.classList.remove('hidden');
  }
  _choose(r) {
    const cb = this._rewardCb;
    this._rewardCb = null;
    this.rewardEl.classList.add('hidden');
    this.game.modal = false;
    this.game.input.requestLock(); // geste utilisateur : on reprend la souris
    cb(r);
  }

  // ---------- Bilan de fin de run ----------
  showSummary(s) {
    const g = this.game;
    g.modal = true;
    document.exitPointerLock?.();
    const mm = Math.floor(s.time / 60), ss = String(Math.floor(s.time % 60)).padStart(2, '0');
    const el = this.summaryEl;
    el.querySelector('h1').textContent = s.victory ? 'Victoire !' : 'Run terminée';
    el.querySelector('h1').className = s.victory ? 'win' : 'lose';
    el.querySelector('.sub').textContent = `${s.island} · graine ${s.seed} · menace ${s.threat}`;
    el.querySelector('.stats').innerHTML = [
      ['Temps', `${mm}:${ss}`], ['Zone atteinte', `${s.zone} / 5`], ['Vagues', `${s.waves} / ${s.totalWaves}`],
      ['Ennemis vaincus', s.kills], ['Dégâts infligés', Math.round(s.dealt)], ['Dégâts subis', Math.round(s.taken)],
    ].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
    el.querySelector('.loot').innerHTML = s.rewards.map((r) => `<span title="${r.name}" style="--rar:${RARITY[r.rarity].color}">${r.icon}</span>`).join('') || '<i>aucune</i>';
    el.querySelector('.next').textContent = 'Retour au menu';
    el.querySelector('.next').onclick = () => { history.replaceState(null, '', location.pathname + location.search.replace(/[?&]seed=\d+/, '')); location.hash = ''; location.reload(); };
    el.querySelector('.alt').onclick = () => { location.hash = `seed-${s.seed}`; location.reload(); };
    el.querySelector('.petals').textContent = `+${s.petals} 🌸 pétales (total : ${this.game.save.petals})`;
    el.classList.remove('hidden');
  }

  toggleDebug() { this.debug.classList.toggle('hidden'); }

  // Chiffre de dégâts flottant au-dessus d'une position monde
  damageNumber(pos, n, { crit = false, toPlayer = false } = {}) {
    const el = document.createElement('div');
    el.className = 'dmg' + (crit ? ' crit' : '') + (toPlayer ? ' hurt' : '');
    el.textContent = crit ? `${n}!` : n;
    this.layer.appendChild(el);
    this.numbers.push({ el, pos: pos.clone(), t: 0, dx: (Math.random() - 0.5) * 30 });
  }
  hurtFlash(dmg) {
    this.vignette.style.transition = 'none';
    this.vignette.style.opacity = Math.min(this.game.reducedFx ? 0.35 : 0.9, 0.35 + dmg / 40) * (this.game.reducedFx ? 0.6 : 1);
    requestAnimationFrame(() => {
      this.vignette.style.transition = 'opacity 0.6s ease-out';
      this.vignette.style.opacity = 0;
    });
  }

  flashSlot(i) { this.kit.flashSlot(i); }
  pulseRelic(id) { this.kit.pulseRelic(id); }

  update(dt) {
    this.kit.update();
    const g = this.game;
    const v = g.player.vitals;
    // Barres (chaque frame : fluide)
    this.hpFill.style.width = `${(v.hp / v.maxHp) * 100}%`;
    this.hpText.textContent = `${Math.ceil(v.hp)} / ${v.maxHp}`;
    this.stFill.style.width = `${(v.stamina / v.maxStamina) * 100}%`;
    this.stBar.classList.toggle('exhausted', v.exhausted);
    this.ko.classList.toggle('hidden', g.player.mode !== 'dead');

    // Chiffres de dégâts : projection écran, montée + fondu
    const w = innerWidth, h = innerHeight;
    for (let i = this.numbers.length - 1; i >= 0; i--) {
      const n = this.numbers[i];
      n.t += dt;
      if (n.t > 0.9) { n.el.remove(); this.numbers.splice(i, 1); continue; }
      this._v.copy(n.pos).project(g.camera);
      if (this._v.z > 1) { n.el.style.opacity = 0; continue; }
      const x = (this._v.x * 0.5 + 0.5) * w + n.dx * n.t;
      const y = (-this._v.y * 0.5 + 0.5) * h - n.t * 60;
      const s = n.t < 0.1 ? 0.6 + n.t * 6 : 1.2 - Math.min(0.2, (n.t - 0.1));
      n.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${s})`;
      n.el.style.opacity = n.t > 0.6 ? 1 - (n.t - 0.6) / 0.3 : 1;
    }

    // Barres de vie des mobs
    for (const [m, el] of this.bars) {
      if (m.removed || !m.alive) { this.removeMobBar(m); continue; }
      const v = m.vitals;
      if (v.hp >= v.maxHp || m.state === 'spawn') { el.style.opacity = 0; continue; }
      this._v.copy(m.position);
      this._v.y += m.height + 0.35;
      this._v.project(g.camera);
      if (this._v.z > 1) { el.style.opacity = 0; continue; }
      el.style.opacity = 1;
      el.style.transform = `translate(${(this._v.x * 0.5 + 0.5) * w}px, ${(-this._v.y * 0.5 + 0.5) * h}px) translate(-50%, -50%)`;
      el.firstChild.style.width = `${(v.hp / v.maxHp) * 100}%`;
      el.classList.toggle('stagger', m.state === 'stagger');
    }
    if (this.boss) {
      const b = this.boss;
      this.bossEl.querySelector('.fill').style.width = `${(b.vitals.hp / b.vitals.maxHp) * 100}%`;
      if (b.final && !b.duelist) this.bossEl.querySelector('.name').textContent = `${b.name} · phase ${b.phase}/3`;
      // Posture de l'adversaire : barre centrale qui s'étend des deux côtés
      if (b.posture) {
        const pf = this.bossEl.querySelector('.posture .fill');
        pf.style.width = `${b.posture.ratio * 100}%`;
        this.bossEl.classList.toggle('broken', b.posture.broken > 0);
      }
    }
    // Posture du joueur + invite d'exécution
    const pp = g.player.posture;
    if (pp) {
      this.ppEl.querySelector('.fill').style.width = `${pp.ratio * 100}%`;
      this.ppEl.classList.toggle('broken', pp.broken > 0);
      this.ppEl.style.opacity = pp.value > 1 || pp.broken > 0 ? 1 : 0.35;
    }
    this.execEl.classList.toggle('hidden', !g.player.canExecute);
    const run = g.run;
    if (run?.hudText) this.waveEl.textContent = run.hudText;
    else if (run) {
      const w = run.state === 'fight' && run.waves ? ` · ${run.waves.remaining} ennemi${run.waves.remaining > 1 ? 's' : ''}` : '';
      this.waveEl.textContent = `Zone ${Math.min(run.zoneI + 1, run.zones.length)}/${run.zones.length} · Vague ${run.waveNumber}/${run.totalWaves}${w}`;
      // Guide vers la prochaine arène : flèche relative à la caméra + distance
      const tgt = run.guideTarget;
      this.guideEl.classList.toggle('hidden', !tgt);
      if (tgt) {
        const p = g.player.position;
        const dx = tgt.x - p.x, dz = tgt.z - p.z;
        const f = g.cam.forward();
        const ang = Math.atan2(dx, dz) - Math.atan2(f.x, f.z);
        this.guideEl.querySelector('.arrow').style.transform = `rotate(${-ang}rad)`;
        this.guideEl.querySelector('.dist').textContent = `${Math.round(Math.hypot(dx, dz))} m`;
      }
    }

    const now = performance.now();
    if (now - this._t < 250) return;
    this._t = now;
    const p = g.player.position;
    this.fps.textContent = `${Math.round(g.loop.fps)} FPS`;
    const b = g.world.biomeAt(p.x, p.z);
    if (b !== this._biome || this._arena !== g.world.name) {
      this._biome = b;
      this._arena = g.world.name;
      this.biome.textContent = g.world.name || `${g.world.gen.island?.name ?? ''} · ${BIOME_NAMES[b]}`;
      this.biome.dataset.biome = b;
    }
    if (!this.debug.classList.contains('hidden')) {
      const s = g.world.stats;
      const info = g.renderer.info.render;
      this.debug.textContent =
        `x ${p.x.toFixed(1)}  y ${p.y.toFixed(1)}  z ${p.z.toFixed(1)}\n` +
        `chunks ${s.chunks} (+${s.pending})  tris ${(s.tris / 1000).toFixed(0)}k\n` +
        `draw ${info.calls}  graine ${g.world.seed}  mode ${g.player.mode}`;
    }
  }
}
