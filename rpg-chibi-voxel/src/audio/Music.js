/*
  Musique procédurale (séquenceur WebAudio à anticipation) : gamme pentatonique,
  nappe, basse, mélodie et percussions. Trois ambiances qui changent en fondu :
    calme (menu / exploration), combat, boss.
*/
const MOODS = {
  calme: { bpm: 84, root: 57, scale: [0, 2, 4, 7, 9], drums: 0, density: 0.35, bright: 1400 },
  combat: { bpm: 122, root: 57, scale: [0, 3, 5, 7, 10], drums: 1, density: 0.55, bright: 2200 },
  boss: { bpm: 138, root: 52, scale: [0, 1, 5, 7, 8], drums: 2, density: 0.65, bright: 2600 },
};
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class Music {
  constructor(audio) {
    this.a = audio;
    this.mood = 'calme';
    this.step = 0;
    this.next = 0;
    this.timer = null;
    this.chord = 0;
  }
  start() {
    if (this.timer) return;
    const c = this.a.ctx;
    this.bus = c.createGain();
    this.bus.gain.value = 0.0001;
    this.bus.gain.setTargetAtTime(1, c.currentTime, 1.5);
    this.bus.connect(this.a.musicBus);
    this.next = c.currentTime + 0.1;
    this.timer = setInterval(() => this._schedule(), 25);
  }
  setMood(m) {
    if (!MOODS[m] || m === this.mood) return;
    this.mood = m;
  }
  _schedule() {
    const c = this.a.ctx;
    while (this.next < c.currentTime + 0.12) {
      this._playStep(this.step, this.next);
      const M = MOODS[this.mood];
      this.next += 60 / M.bpm / 4; // doubles croches
      this.step = (this.step + 1) % 64;
    }
  }
  _note(freq, t, dur, type, peak, cutoff) {
    const c = this.a.ctx;
    const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = type; o.frequency.value = freq;
    f.type = 'lowpass'; f.frequency.value = cutoff;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(this.bus);
    o.start(t); o.stop(t + dur + 0.05);
  }
  _hit(t, kind) {
    const c = this.a.ctx;
    if (kind === 'kick') {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
      g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      o.connect(g).connect(this.bus); o.start(t); o.stop(t + 0.25);
    } else {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.a.noise;
      f.type = kind === 'hat' ? 'highpass' : 'bandpass'; f.frequency.value = kind === 'hat' ? 7000 : 1800;
      const d = kind === 'hat' ? 0.04 : 0.12;
      g.gain.setValueAtTime(kind === 'hat' ? 0.08 : 0.22, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      s.connect(f).connect(g).connect(this.bus); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.02);
    }
  }
  _playStep(step, t) {
    const M = MOODS[this.mood];
    const sc = M.scale;
    const beat = 60 / M.bpm;
    // Accord qui change toutes les 16 doubles croches (progression simple I - VI - IV - V)
    if (step % 16 === 0) this.chord = [0, 3, 1, 4][(step / 16) % 4];
    const deg = (i) => M.root + sc[(this.chord + i) % sc.length] + 12 * Math.floor((this.chord + i) / sc.length);
    // Nappe
    if (step % 16 === 0) for (const i of [0, 2, 4]) this._note(mtof(deg(i)), t, beat * 4, 'triangle', 0.045, 900);
    // Basse
    if (step % 4 === 0) this._note(mtof(deg(0) - 12), t, beat * 0.9, M.drums ? 'sawtooth' : 'sine', M.drums ? 0.09 : 0.08, 400);
    // Mélodie pentatonique aléatoire mais posée sur les temps
    if (step % 2 === 0 && Math.random() < M.density) {
      const n = deg(Math.floor(Math.random() * 5)) + 12;
      this._note(mtof(n), t, beat * (Math.random() < 0.3 ? 1 : 0.45), 'square', 0.035, M.bright);
    }
    // Percussions
    if (M.drums) {
      if (step % 4 === 0) this._hit(t, 'kick');
      if (step % 8 === 4) this._hit(t, 'snare');
      if (step % 2 === 0) this._hit(t, 'hat');
      if (M.drums > 1 && step % 4 === 2) this._hit(t, 'kick');
    } else if (step % 8 === 0) this._hit(t, 'hat');
  }
}
