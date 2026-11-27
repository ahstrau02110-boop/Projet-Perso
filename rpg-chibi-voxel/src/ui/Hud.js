import { BIOME_NAMES } from '../world/generator.js';

// HUD : biome courant, FPS, panneau debug (F3), écran pause avec réglage de distance de vue
export class Hud {
  constructor(game) {
    this.game = game;
    this.fps = document.getElementById('fps');
    this.biome = document.getElementById('biome');
    this.debug = document.getElementById('debug');
    this.start = document.getElementById('start');
    this.start.addEventListener('click', () => game.input.requestLock());

    const slider = document.getElementById('view');
    const label = document.getElementById('viewVal');
    slider.value = game.world.viewDistance;
    label.textContent = slider.value;
    // Le panneau de réglages ne doit pas relancer la partie au clic
    document.getElementById('settings').addEventListener('click', (e) => e.stopPropagation());
    slider.addEventListener('input', () => {
      label.textContent = slider.value;
      game.setViewDistance(parseInt(slider.value, 10));
    });

    game.input.onLockChange = (locked) => {
      game.paused = !locked;
      this.start.classList.toggle('hidden', locked);
      this.start.querySelector('p').textContent = 'Cliquer pour reprendre';
    };
    this._t = 0;
    this._biome = -1;
  }
  toggleDebug() { this.debug.classList.toggle('hidden'); }
  update() {
    const now = performance.now();
    if (now - this._t < 250) return;
    this._t = now;
    const g = this.game;
    const p = g.player.position;
    this.fps.textContent = `${Math.round(g.loop.fps)} FPS`;
    const b = g.world.biomeAt(p.x, p.z);
    if (b !== this._biome) {
      this._biome = b;
      this.biome.textContent = BIOME_NAMES[b];
      this.biome.dataset.biome = b;
    }
    if (!this.debug.classList.contains('hidden')) {
      const s = g.world.stats;
      const info = g.renderer.info.render;
      this.debug.textContent =
        `x ${p.x.toFixed(1)}  y ${p.y.toFixed(1)}  z ${p.z.toFixed(1)}\n` +
        `chunks ${s.chunks} (+${s.pending})  tris ${(s.tris / 1000).toFixed(0)}k\n` +
        `draw ${info.calls}  graine ${g.world.seed}`;
    }
  }
}
