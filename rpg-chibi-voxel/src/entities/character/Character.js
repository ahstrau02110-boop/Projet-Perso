/*
  Interface d'un personnage affichable, indépendante du modèle (rig procédural ou glTF skinné).
    root            Object3D placé dans la scène ; l'entité pilote position / rotation.y
    body            Object3D enfant pour les décalages visuels (lissage de marche, visibilité)
    anim            AnimationController
    socket(name)    point d'attache : 'hand_r' | 'hand_l' | 'head' | 'chest' | 'overhead'
    setExpression(name, duration)   visage (sans effet sur un modèle sans visage animé)
    exprBusy        vrai si une expression temporaire est en cours
    bounce(amount)  impulsion de squash & stretch (sans effet si non supporté)
    setFlash(k)     flash blanc de dégât (0..1)
    spawnScale(k)   échelle d'apparition / disparition (0..1)
    dispose()
*/
export class Character {
  constructor() {
    this.root = null;
    this.body = null;
    this.anim = null;
    this.sockets = {};
  }
  socket(name) { return this.sockets[name] || this.body; }
  setExpression() {}
  get exprBusy() { return false; }
  bounce() {}
  setFlash() {}
  setTint() {}
  spawnScale(k) { this.body.scale.setScalar(k); }
  dispose() {}
}
