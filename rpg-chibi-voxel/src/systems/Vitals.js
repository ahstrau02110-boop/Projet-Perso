// Vie et endurance : coûts, régénération après un délai, épuisement
export class Vitals {
  constructor({ hp = 100, stamina = 100 } = {}) {
    this.maxHp = hp; this.hp = hp;
    this.maxStamina = stamina; this.stamina = stamina;
    this.staminaDelay = 0; // pause de régénération après une dépense
    this.exhausted = false; // vidé : il faut remonter à 25 % avant de resprinter
    this.combatTimer = 0; // temps depuis le dernier coup reçu/donné
    this.regenMult = 1;
  }
  get alive() { return this.hp > 0; }
  // Dépense ponctuelle ; renvoie false si pas assez d'endurance
  spend(cost) {
    if (this.stamina < cost * 0.5 || this.exhausted) return false;
    this.stamina = Math.max(0, this.stamina - cost);
    this.staminaDelay = 0.8;
    if (this.stamina <= 0) this.exhausted = true;
    return true;
  }
  // Dépense continue (sprint, planeur) ; renvoie false si vide
  drain(rate, dt) {
    if (this.exhausted) return false;
    this.stamina = Math.max(0, this.stamina - rate * dt);
    this.staminaDelay = 0.5;
    if (this.stamina <= 0) { this.exhausted = true; return false; }
    return true;
  }
  damage(n) {
    this.hp = Math.max(0, this.hp - n);
    this.combatTimer = 0;
  }
  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); }
  update(dt) {
    this.combatTimer += dt;
    if (this.staminaDelay > 0) this.staminaDelay -= dt;
    else this.stamina = Math.min(this.maxStamina, this.stamina + 32 * this.regenMult * dt);
    if (this.exhausted && this.stamina >= this.maxStamina * 0.25) this.exhausted = false;
    // Régénération lente de la vie hors combat
    if (this.combatTimer > 6 && this.hp > 0) this.heal(3 * dt);
  }
  reset() { this.hp = this.maxHp; this.stamina = this.maxStamina; this.exhausted = false; }
}
