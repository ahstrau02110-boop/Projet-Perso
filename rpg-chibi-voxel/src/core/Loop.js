// Boucle principale : requestAnimationFrame, dt borné, compteur FPS lissé
export class Loop {
  constructor(update) {
    this.update = update;
    this.last = 0;
    this.fps = 60;
    this._acc = 0;
    this._frames = 0;
    this._tick = this._tick.bind(this);
  }
  start() {
    this.last = performance.now();
    requestAnimationFrame(this._tick);
  }
  _tick(now) {
    // dt borné à 1/20 s pour éviter les sauts après un onglet en arrière-plan
    const dt = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    this._acc += dt;
    this._frames++;
    if (this._acc >= 0.5) {
      this.fps = this._frames / this._acc;
      this._acc = 0;
      this._frames = 0;
    }
    this.update(dt, now / 1000);
    requestAnimationFrame(this._tick);
  }
}
