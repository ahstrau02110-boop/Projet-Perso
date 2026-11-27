import { Character } from './Character.js';
import { AnimationController } from './AnimationController.js';
import { ChibiRig } from '../ChibiRig.js';
import { PARTS } from '../MobParts.js';

// Contrôleur procédural : délègue au ChibiRig (poses calculées, pas de clips)
class ChibiAnimController extends AnimationController {
  constructor(rig) { super(); this.rig = rig; }
  _onPlay(name) { this.rig.play(name); }
  _onStop() { this.rig.action = null; }
  _animate(dt) { this.rig.update(dt, this.loco); }
}

/*
  Personnage chibi-stickman (ancien style) derrière l'interface Character.
  def = { skin, outfit, shoes, scarf, sprout, parts: [...], flash: bool }
*/
export class ChibiCharacter extends Character {
  constructor(def = {}) {
    super();
    const rig = (this.rig = new ChibiRig(def));
    for (const p of def.parts || []) PARTS[p]?.(rig, rig.opts.headR, def);
    this.root = rig.root;
    this.body = rig.squash;
    this.anim = new ChibiAnimController(rig);
    this.sockets = { hand_r: rig.handR, hand_l: rig.handL, head: rig.head, chest: rig.torso, overhead: rig.squash };
    // Matériaux propres à l'instance pour le flash de dégât
    this.mats = new Map();
    if (def.flash) {
      rig.root.traverse((m) => {
        if (!m.isMesh || !m.material.isMeshToonMaterial) return;
        if (!this.mats.has(m.material)) this.mats.set(m.material, m.material.clone());
        m.material = this.mats.get(m.material);
        m.castShadow = m.geometry.type === 'SphereGeometry' || m.geometry.type === 'CapsuleGeometry';
      });
    }
  }
  setExpression(name, d) { this.rig.setExpression(name, d); }
  get exprBusy() { return this.rig.exprT > 0; }
  bounce(a) { this.rig.bounce(a); }
  setFlash(k) { for (const m of this.mats.values()) m.emissive.setScalar(k * 0.7); }
  dispose() { for (const m of this.mats.values()) m.dispose(); }
}
