/*
  Bruitages synthétisés : chaque effet = quelques oscillateurs / bruit filtré avec enveloppe.
  Appels sans effet tant que l'audio n'est pas débloqué.
*/
export class Sfx {
  constructor(audio) { this.a = audio; this.last = {}; }

  // Limite la répétition d'un même son (ex. 10 coups dans la même frame)
  _ok(name, gap = 0.03) {
    const c = this.a.ctx;
    if (!c) return false;
    if (this.last[name] && c.currentTime - this.last[name] < gap) return false;
    this.last[name] = c.currentTime;
    return true;
  }
  _env(g, t, a, d, peak) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  _osc(type, f0, f1, dur, peak = 0.3, delay = 0) {
    const c = this.a.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    this._env(g, t, 0.005, dur, peak);
    o.connect(g).connect(this.a.sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
  }
  _noise(filter, f0, f1, dur, peak = 0.3, q = 1, delay = 0) {
    const c = this.a.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.a.noise;
    f.type = filter; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    this._env(g, t, 0.004, dur, peak);
    s.connect(f).connect(g).connect(this.a.sfxBus);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }

  // --- Combat ---
  hit(heavy = false, crit = false) {
    if (!this._ok('hit')) return;
    this._noise('lowpass', heavy ? 1800 : 3000, 200, heavy ? 0.18 : 0.1, heavy ? 0.5 : 0.35);
    this._osc('sine', heavy ? 140 : 190, 50, heavy ? 0.2 : 0.12, heavy ? 0.5 : 0.35);
    if (crit) this._osc('triangle', 1400, 900, 0.12, 0.12);
  }
  hurt() { if (this._ok('hurt')) { this._osc('sawtooth', 220, 90, 0.2, 0.18); this._noise('lowpass', 1200, 200, 0.15, 0.3); } }
  whoosh(big = false) { if (this._ok('whoosh', 0.06)) this._noise('bandpass', big ? 500 : 900, big ? 2500 : 3500, big ? 0.22 : 0.14, big ? 0.22 : 0.14, 1.5); }
  block() { if (this._ok('block')) { this._osc('square', 320, 260, 0.08, 0.12); this._noise('highpass', 3000, 1500, 0.06, 0.15); } }
  parry() {
    if (!this._ok('parry')) return;
    for (const [f, d] of [[1320, 0.5], [1980, 0.4], [2640, 0.3]]) this._osc('sine', f, f * 0.98, d, 0.16);
    this._noise('highpass', 6000, 3000, 0.08, 0.2);
  }
  finisher() { if (this._ok('fin')) { this._osc('sine', 90, 40, 0.5, 0.6); this._noise('lowpass', 1200, 100, 0.4, 0.4); } }
  dodge() { if (this._ok('dodge')) this._noise('bandpass', 2000, 600, 0.18, 0.12, 2); }
  jump() { if (this._ok('jump')) this._osc('sine', 300, 520, 0.12, 0.08); }
  land() { if (this._ok('land')) this._noise('lowpass', 600, 120, 0.1, 0.18); }
  // --- Techniques ---
  ki() { if (this._ok('ki')) { this._osc('sawtooth', 900, 300, 0.18, 0.1); this._osc('sine', 600, 1200, 0.12, 0.12); } }
  fire() { if (this._ok('fire')) { this._noise('lowpass', 900, 80, 0.6, 0.5); this._osc('sine', 80, 35, 0.5, 0.4); } }
  bolt() { if (this._ok('bolt')) { this._noise('highpass', 5000, 1500, 0.25, 0.35); this._osc('square', 120, 60, 0.15, 0.15); } }
  ice() { if (this._ok('ice')) for (let i = 0; i < 4; i++) this._osc('triangle', 1800 + i * 400, 2200 + i * 400, 0.25, 0.06, i * 0.05); }
  wave() { if (this._ok('wave')) this._noise('bandpass', 300, 1800, 0.5, 0.25, 0.8); }
  // --- Évènements ---
  gong() { if (this._ok('gong', 0.5)) { this._osc('sine', 196, 190, 1.6, 0.25); this._osc('sine', 293, 288, 1.2, 0.12); } }
  roar() { if (this._ok('roar', 0.5)) { this._osc('sawtooth', 110, 55, 1.0, 0.3); this._noise('lowpass', 800, 150, 0.9, 0.35); } }
  pickup() { if (this._ok('pick')) [523, 659, 784].forEach((f, i) => this._osc('triangle', f, f, 0.18, 0.12, i * 0.06)); }
  synergy() { if (this._ok('syn')) [523, 659, 784, 1046].forEach((f, i) => this._osc('sine', f, f, 0.35, 0.12, i * 0.07)); }
  victory() { if (this._ok('vic', 1)) [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this._osc('triangle', f, f, 0.3, 0.15, i * 0.14)); }
  defeat() { if (this._ok('def', 1)) [392, 349, 311, 262].forEach((f, i) => this._osc('triangle', f, f * 0.99, 0.45, 0.13, i * 0.22)); }
  thunder() { if (this._ok('thunder', 1)) { this._noise('lowpass', 400, 60, 2.2, 0.5); this._osc('sine', 50, 30, 1.8, 0.35); } }
  click() { if (this._ok('click', 0.02)) this._osc('sine', 880, 660, 0.06, 0.08); }
}
