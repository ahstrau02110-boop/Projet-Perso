// HUD minimal : FPS + écran de démarrage/pause lié au verrouillage du pointeur
export class Hud {
  constructor(game) {
    this.game = game;
    this.fps = document.getElementById('fps');
    this.start = document.getElementById('start');
    this.start.addEventListener('click', () => game.input.requestLock());
    game.input.onLockChange = (locked) => {
      game.paused = !locked;
      this.start.classList.toggle('hidden', locked);
      this.start.querySelector('p').textContent = locked ? '' : 'Cliquer pour reprendre';
    };
    this._t = 0;
  }
  update() {
    const now = performance.now();
    if (now - this._t > 250) {
      this._t = now;
      this.fps.textContent = `${Math.round(this.game.loop.fps)} FPS`;
    }
  }
}
