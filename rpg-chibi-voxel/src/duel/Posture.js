/*
  Posture (équilibre) façon Sifu : chaque coup encaissé, bloqué ou contré la remplit.
  Pleine → garde brisée : le combattant est ouvert (exécution possible sur un adversaire).
  Elle redescend après un court répit sans nouvelle pression.
*/
export class Posture {
  constructor(max = 100) {
    this.max = max;
    this.value = 0;
    this.delay = 0;
    this.broken = 0; // temps restant de garde brisée
  }
  add(n) {
    if (this.broken > 0) return false;
    this.value = Math.min(this.max, this.value + n);
    this.delay = 1.6;
    if (this.value >= this.max) { this.broken = 1; return true; } // brisée !
    return false;
  }
  update(dt, hpRatio = 1) {
    if (this.broken > 0) return;
    if (this.delay > 0) { this.delay -= dt; return; }
    // Récupère plus vite quand la vie est haute
    this.value = Math.max(0, this.value - (8 + 14 * hpRatio) * dt);
  }
  reset() { this.value = 0; this.broken = 0; this.delay = 0; }
  get ratio() { return this.value / this.max; }
}

// Posture infligée selon le type de coup
export const POSTURE = {
  hit: 0.55, // × dégâts, coup encaissé
  block: 1.3, // × dégâts, coup bloqué
  heavy: 1.6, // multiplicateur supplémentaire pour coups lourds / finishers
  parried: 30, // fixe : l'attaquant contré
};
