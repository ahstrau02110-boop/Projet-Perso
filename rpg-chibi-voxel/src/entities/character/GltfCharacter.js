import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Character } from './Character.js';
import { AnimationController } from './AnimationController.js';
import { Assets } from '../../core/Assets.js';
import { patchToon, toonGradient } from '../../core/ToonMaterials.js';
import { LOCO_CLIPS } from '../../data/animations.js';

const FADE = 0.2;
const WHITE = new THREE.Color(1, 1, 1); // crossfade par défaut entre états de locomotion (s)

/*
  Contrôleur glTF : AnimationMixer + machine à états de locomotion
  (idle / marche / footing / sprint / saut / chute / réception / nage / planeur / garde / étourdi / mort)
  avec crossfades, et actions ponctuelles (attaques, esquive, sorts, réactions) jouées par-dessus.
*/
class GltfAnimController extends AnimationController {
  constructor(model) {
    super();
    this.mixer = new THREE.AnimationMixer(model);
    // Os du haut du corps (à partir de spine_02) pour la couche « upper »
    this.upperBones = new Set();
    model.getObjectByName('spine_02')?.traverse((o) => { if (o.isBone) this.upperBones.add(o.name); });
    this.upperAction = null;
    this.actions = new Map();
    this.base = null; // AnimationAction de locomotion courante
    this.baseKey = null;
    this.oneShot = null; // action ponctuelle en cours (AnimationAction)
    this.prevMode = 'ground';
    this.landT = 0;
  }
  _action(clipName) {
    let a = this.actions.get(clipName);
    if (!a) {
      const clip = Assets.clips[clipName];
      if (!clip) { console.warn('Clip manquant :', clipName); return null; }
      a = this.mixer.clipAction(clip);
      this.actions.set(clipName, a);
    }
    return a;
  }

  // Choix de l'état de locomotion selon l'état physique
  _locoKey() {
    const l = this.loco;
    if (l.mode === 'dead') return 'dead';
    if (l.mode === 'victory') return 'victory';
    if (l.mode === 'swim') return l.speed > 0.5 ? 'swim' : 'swimIdle';
    if (l.mode === 'glide') return 'glide';
    if (l.mode === 'air') return l.vy > 2 && this.prevMode !== 'air' ? 'jumpStart' : (this.baseKey === 'jumpStart' && this.base?.isRunning() ? 'jumpStart' : 'fall');
    if (this.landT > 0) return 'land';
    if (l.stunned) return 'stunned';
    if (l.guard && l.speed < 0.3) return 'guard';
    // Duel : déplacement en garde face à l'adversaire
    if (l.strafe && l.speed >= 0.3) {
      const { x, z } = l.strafe;
      if (Math.abs(x) > Math.abs(z) * 0.8) return x > 0 ? 'strafeR' : 'strafeL';
      return z < 0 ? 'back' : 'advance';
    }
    if (l.guard) return 'guard';
    if (l.speed < 0.3) return 'idle';
    if (l.speed < 2.6) return 'walk';
    if (l.speed < 5.4) return 'jog';
    return 'sprint';
  }

  _setBase(key) {
    const def = LOCO_CLIPS[key];
    const a = this._action(def.clip);
    if (!a) return;
    if (key !== this.baseKey) {
      a.reset();
      a.setLoop(def.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
      a.clampWhenFinished = !!def.once;
      a.enabled = true;
      a.setEffectiveWeight(1);
      a.play();
      // Fondu depuis l'action ponctuelle qui vient de finir, sinon depuis l'ancien état
      const from = this.fadeFrom || this.base;
      if (from && from !== a) a.crossFadeFrom(from, this.fadeFrom ? 0.15 : key === 'land' ? 0.08 : FADE, false);
      this.fadeFrom = null;
      this.base = a;
      this.baseKey = key;
    }
    // Vitesse du clip calée sur la vitesse réelle (pieds qui ne glissent pas)
    a.timeScale = def.speed ? THREE.MathUtils.clamp(this.loco.speed / def.speed, 0.6, 1.7) : (def.timeScale || 1);
  }

  // Version « haut du corps » d'un clip (pistes des os à partir de spine_02), mise en cache
  _upperClip(name) {
    const key = `${name}__upper`;
    if (!Assets.clips[key]) {
      const src = Assets.clips[name];
      Assets.clips[key] = new THREE.AnimationClip(key, src.duration,
        src.tracks.filter((t) => this.upperBones.has(t.name.split('.')[0])));
    }
    return key;
  }

  _onPlay(name, h) {
    const ev = h.ev;
    if (!ev.clip) return;
    const upper = ev.layer === 'upper';
    const a = this._action(upper ? this._upperClip(ev.clip) : ev.clip);
    if (!a) return;
    a.reset();
    a.setLoop(ev.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    a.clampWhenFinished = !ev.loop;
    a.timeScale = ev.speed || 1;
    a.enabled = true;
    if (upper) {
      // Poids élevé : domine la locomotion sur les os du haut, les jambes restent libres
      const prev = this.upperAction;
      a.play();
      a._scheduleFading(0.08, 0, 30); // fondu d'entrée jusqu'au poids 30 (fadeIn s'arrête à 1)
      if (prev && prev !== a) prev.fadeOut(0.08);
      this.upperAction = a;
      return;
    }
    a.setEffectiveWeight(1);
    a.play();
    const from = this.oneShot && this.oneShot !== a ? this.oneShot : this.base;
    if (from) a.crossFadeFrom(from, 0.07, false);
    this.oneShot = a;
  }
  _onSpeed(h) {
    if (h === this.current && this.oneShot) this.oneShot.timeScale = h.speed;
    else if (h === this.upper && this.upperAction) this.upperAction.timeScale = h.speed;
  }
  _onStopUpper() {
    if (this.upperAction) { this.upperAction.fadeOut(0.15); this.upperAction = null; }
  }
  _onStop() { this._endOneShot(); }
  _endOneShot() {
    if (!this.oneShot) return;
    this.fadeFrom = this.oneShot;
    this.oneShot = null;
    this.baseKey = null; // force la reprise de la locomotion (en fondu)
  }

  _animate(dt) {
    const l = this.loco;
    if (this.prevMode === 'air' && l.mode === 'ground') this.landT = 0.25;
    if (this.landT > 0) this.landT -= dt;
    const key = this._locoKey();
    this.prevMode = l.mode;
    // Une action ponctuelle masque la locomotion ; à sa fin on revient en fondu
    if (this.oneShot && !this.current) this._endOneShot();
    if (!this.oneShot) this._setBase(key);
    else this.baseKey = null;
    this.mixer.update(dt);
  }
}

/*
  Personnage glTF skinné (squelette humanoïde Quaternius) derrière l'interface Character.
  def = { model: 'gltf', asset: 'mannequin', colors: { M_Main, M_Joints }, height }
*/
export class GltfCharacter extends Character {
  constructor(def) {
    super();
    const src = Assets.models[def.asset || 'mannequin'];
    if (!src) throw new Error(`Modèle glTF absent : ${def.asset}`);
    const model = cloneSkinned(src.scene);
    // Matériaux cel-shading propres à l'instance (recoloration + flash de dégât)
    this.mats = [];
    const colors = def.colors || {};
    model.traverse((o) => {
      if (!o.isMesh) return;
      const name = o.material.name;
      const m = patchToon(new THREE.MeshToonMaterial({
        color: colors[name] || o.material.color, gradientMap: toonGradient(),
      }));
      m.name = name;
      o.material = m;
      this.mats.push(m);
      o.castShadow = true;
      o.frustumCulled = false; // la boîte englobante d'un SkinnedMesh ne suit pas l'animation
    });
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.body.add(model);
    if (def.height) model.scale.setScalar(def.height / 1.83);
    this.model = model;
    this.isGltf = true;
    this.hasDeathAnim = true;

    // Sockets : objets enfants des os (les armes s'y accrochent)
    const sock = (bone, name) => {
      const b = model.getObjectByName(bone);
      const s = new THREE.Object3D();
      s.name = `socket_${name}`;
      (b || model).add(s);
      return s;
    };
    const overhead = new THREE.Group();
    overhead.position.y = (def.height || 1.83) + 0.25;
    this.body.add(overhead);
    this.sockets = {
      hand_r: sock('hand_r', 'hand_r'), hand_l: sock('hand_l', 'hand_l'),
      head: sock('Head', 'head'), chest: sock('spine_03', 'chest'), overhead,
      weapon_r: this._weaponSocket(model, 'r'),
      weapon_l: this._weaponSocket(model, 'l'),
      pole_r: this._poleSocket(model),
    };
    this.anim = new GltfAnimController(model);
  }
  /*
    Socket d'arme dans la main droite : la lame (axe -Y de l'arme) est orientée selon
    l'axe des jointures (auriculaire -> index), comme une poignée tenue dans le poing,
    et placée au creux de la main. Calculé une fois en pose de repos.
  */
  _weaponSocket(model, side = 'r') {
    const hand = model.getObjectByName(`hand_${side}`);
    const idx = model.getObjectByName(`index_01_${side}`), pky = model.getObjectByName(`pinky_01_${side}`);
    const mid = model.getObjectByName(`middle_01_${side}`);
    const s = new THREE.Object3D();
    s.name = `socket_weapon_${side}`;
    if (!hand || !idx || !pky) return s;
    model.updateMatrixWorld(true);
    const hq = hand.getWorldQuaternion(new THREE.Quaternion()).invert();
    const a = idx.getWorldPosition(new THREE.Vector3()), b = pky.getWorldPosition(new THREE.Vector3());
    const dir = a.sub(b).normalize().applyQuaternion(hq);
    s.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
    // Creux de la main : à mi-chemin du poignet et de la base des doigts
    if (mid) s.position.copy(hand.worldToLocal(mid.getWorldPosition(new THREE.Vector3()))).multiplyScalar(0.55);
    // La poignée (y ≈ 0 de l'arme) est au centre : on décale pour que la garde dépasse côté pouce
    s.translateY(0.06);
    hand.add(s);
    return s;
  }

  /*
    Socket enfant d'un os dont les axes valent ceux du personnage (Y haut, Z avant)
    dans la pose de repos : les accessoires se modélisent sans connaître l'orientation de l'os.
  */
  alignedSocket(boneName) {
    const key = `aligned_${boneName}`;
    if (this.sockets[key]) return this.sockets[key];
    const bone = this.model.getObjectByName(boneName);
    const s = new THREE.Object3D();
    if (bone) {
      this.restPose(() => {
        const q = bone.getWorldQuaternion(new THREE.Quaternion());
        const rq = this.root.getWorldQuaternion(new THREE.Quaternion());
        s.quaternion.copy(q.invert().multiply(rq));
        // Compense l'échelle du modèle pour garder des tailles en mètres
        s.scale.setScalar(1 / this.model.scale.x);
      });
      bone.add(s);
    }
    this.sockets[key] = s;
    return s;
  }
  // Exécute fn avec le squelette en pose de repos (sans perturber l'animation en cours)
  restPose(fn) {
    const saved = [];
    this.model.traverse((o) => { if (o.isBone) saved.push([o, o.quaternion.clone(), o.position.clone()]); });
    this.model.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.pose(); });
    this.root.updateMatrixWorld(true);
    fn();
    for (const [o, q, p] of saved) { o.quaternion.copy(q); o.position.copy(p); }
    this.root.updateMatrixWorld(true);
  }

  // Flash blanc de dégât, mélangé à une teinte d'état éventuelle (brûlure, gel...)
  // Socket « hampe » (lance) : l'arme prolonge l'avant-bras (-Y = coude → main)
  _poleSocket(model) {
    const hand = model.getObjectByName('hand_r'), fore = model.getObjectByName('lowerarm_r');
    const s = new THREE.Object3D();
    if (!hand || !fore) return s;
    model.updateMatrixWorld(true);
    const hq = hand.getWorldQuaternion(new THREE.Quaternion()).invert();
    const dir = hand.getWorldPosition(new THREE.Vector3()).sub(fore.getWorldPosition(new THREE.Vector3())).normalize().applyQuaternion(hq);
    s.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
    s.translateY(-0.06);
    hand.add(s);
    return s;
  }

  setFlash(k) {
    this._flash = k;
    for (const m of this.mats) {
      if (this.tint) m.emissive.copy(this.tint).multiplyScalar(this.tintK).lerp(WHITE, k * 0.6);
      else m.emissive.setScalar(k * 0.6);
    }
  }
  setTint(color, k = 0.35) {
    this.tint = color ? (this.tint || new THREE.Color()).set(color) : null;
    this.tintK = k;
    this.setFlash(this._flash || 0);
  }
  // Libère tout ce qui est propre à l'instance (pas la géométrie partagée du modèle source)
  dispose() {
    for (const m of this.mats) m.dispose();
    this.anim.mixer.stopAllAction();
    this.anim.mixer.uncacheRoot(this.model);
    this.root.traverse((o) => {
      if (o.isSkinnedMesh) o.skeleton.dispose(); // texture des os
      if (o.isMesh && o.userData.owned) o.geometry.dispose();
    });
  }
}
