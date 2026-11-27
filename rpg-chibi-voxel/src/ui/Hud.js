import * as THREE from 'three';
import { BIOME_NAMES } from '../world/generator.js';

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
    this.bars = new Map(); // mob -> élément barre de vie
    this.bossEl = document.getElementById('boss');
    this.waveEl = document.getElementById('wave');
    this.start.addEventListener('click', () => game.input.requestLock());

    this.loadEl = document.getElementById('loading');
    this.loadFill = document.querySelector('#loading .fill');
    this.calloutEl = document.getElementById('callout');
    this.speedlines = document.getElementById('speedlines');

    game.input.onLockChange = (locked) => {
      game.paused = !locked;
      this.start.classList.toggle('hidden', locked);
      this.start.querySelector('p').textContent = 'Cliquer pour reprendre';
    };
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
  speedBurst(duration = 0.35) {
    const el = this.speedlines;
    el.style.transition = 'none';
    el.style.opacity = 1;
    clearTimeout(this._sl);
    this._sl = setTimeout(() => { el.style.transition = 'opacity 0.3s'; el.style.opacity = 0; }, duration * 1000);
  }
  // Petite barre de vie en pilule au-dessus d'un mob (visible quand blessé)
  mobBar(m) {
    if (m.isBoss) return;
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
    this.bossEl.querySelector('.name').textContent = m.name;
    this.bossEl.classList.remove('hidden');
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
    this.vignette.style.opacity = Math.min(0.9, 0.35 + dmg / 40);
    requestAnimationFrame(() => {
      this.vignette.style.transition = 'opacity 0.6s ease-out';
      this.vignette.style.opacity = 0;
    });
  }

  update(dt) {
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
    if (this.boss) this.bossEl.querySelector('.fill').style.width = `${(this.boss.vitals.hp / this.boss.vitals.maxHp) * 100}%`;
    if (g.waves) this.waveEl.textContent = `Vague ${g.waves.wave} · ${g.waves.remaining} ennemi${g.waves.remaining > 1 ? 's' : ''}`;

    const now = performance.now();
    if (now - this._t < 250) return;
    this._t = now;
    const p = g.player.position;
    this.fps.textContent = `${Math.round(g.loop.fps)} FPS`;
    const b = g.world.biomeAt(p.x, p.z);
    if (b !== this._biome) {
      this._biome = b;
      this.biome.textContent = `${g.world.gen.island?.name ?? ''} · ${BIOME_NAMES[b]}`;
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
