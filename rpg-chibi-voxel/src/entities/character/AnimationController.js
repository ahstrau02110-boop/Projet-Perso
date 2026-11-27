import { ACTION_EVENTS } from '../../data/animations.js';

/*
  Action en cours (attaque, esquive, sort...) : temps écoulé + marqueurs d'événements.
  in('impact')   → vrai pendant la fenêtre
  passed('chain')→ vrai une fois le marqueur franchi
  fired('release') → vrai une seule fois, à la frame où le marqueur est franchi
*/
export class ActionHandle {
  constructor(name, events = ACTION_EVENTS[name] || { duration: 0.3 }) {
    this.name = name;
    this.ev = events;
    this.t = 0;
    this.prevT = -1;
    this.done = false;
    this.cancelled = false;
  }
  get duration() { return this.ev.duration; }
  advance(dt) {
    this.prevT = this.t;
    this.t += dt;
    if (this.t >= this.ev.duration) this.done = true;
  }
  in(win) {
    const w = this.ev[win];
    return !!w && this.t >= w[0] && this.t <= w[1];
  }
  // Fenêtre élargie (ex. traînée de lame un peu avant/après l'impact)
  near(win, before = 0, after = 0) {
    const w = this.ev[win];
    return !!w && this.t >= w[0] - before && this.t <= w[1] + after;
  }
  passed(marker) {
    const m = this.ev[marker];
    if (m === undefined) return false;
    return this.t >= (Array.isArray(m) ? m[0] : m);
  }
  fired(marker) {
    const m = this.ev[marker];
    if (m === undefined) return false;
    const at = Array.isArray(m) ? m[0] : m;
    return this.prevT < at && this.t >= at;
  }
}

/*
  Interface commune des contrôleurs d'animation (procédural chibi aujourd'hui,
  AnimationMixer + machine à états glTF ensuite).
    setLocomotion(state)  état continu : { speed, run, grounded, vy, mode, guard, stunned }
    play(name) → ActionHandle   action ponctuelle (crossfade côté glTF)
    current                    ActionHandle en cours ou null
    update(dt)                 avance animations + handle (dt déjà ralenti par hitstop/ralenti)
    timeScale                  multiplicateur local (ex. mixer.timeScale)
    time                       horloge d'animation (effets secondaires : voile, etc.)
*/
export class AnimationController {
  constructor() {
    this.current = null;
    this.loco = { speed: 0, run: 0, grounded: true, vy: 0, mode: 'ground' };
    this.timeScale = 1;
    this.time = 0;
  }
  setLocomotion(state) { this.loco = state; }
  play(name) {
    if (this.current && !this.current.done) this.current.cancelled = true;
    this.current = new ActionHandle(name);
    this._onPlay(name);
    return this.current;
  }
  stop() { if (this.current) this.current.cancelled = true; this.current = null; this._onStop(); }
  update(dt) {
    const d = dt * this.timeScale;
    this.time += d;
    if (this.current) {
      this.current.advance(d);
      if (this.current.done) this.current = null;
    }
    this._animate(d);
  }
  // À implémenter par les sous-classes
  _onPlay() {}
  _onStop() {}
  _animate() {}
}
