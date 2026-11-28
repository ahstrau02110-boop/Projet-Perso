import { Sfx } from './Sfx.js';
import { Music } from './Music.js';

/*
  Audio WebAudio, tout synthétisé (aucun fichier) : bus maître → musique / effets.
  Le contexte ne démarre qu'après un geste de l'utilisateur (règle des navigateurs).
*/
export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.sfx = new Sfx(this);
    this.music = new Music(this);
    this.vol = { master: 0.8, music: 0.5, sfx: 0.8 };
  }
  // À appeler sur un clic / une touche
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain();
    this.musicBus = c.createGain();
    this.sfxBus = c.createGain();
    // Léger compresseur : évite la saturation quand tout sonne en même temps
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.musicBus.connect(this.master);
    this.sfxBus.connect(this.master);
    this.master.connect(comp).connect(c.destination);
    // Bruit blanc réutilisable
    const len = c.sampleRate;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.setVolumes(this.vol);
    this.music.start();
  }
  setVolumes(v) {
    this.vol = { ...this.vol, ...v };
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.05);
    this.musicBus.gain.setTargetAtTime(this.vol.music * 0.6, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
  }
  get ready() { return !!this.ctx; }
}
