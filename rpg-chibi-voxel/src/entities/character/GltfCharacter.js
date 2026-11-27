import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Character } from './Character.js';
import { AnimationController } from './AnimationController.js';
import { Assets } from '../../core/Assets.js';
import { patchToon, toonGradient } from '../../core/ToonMaterials.js';
import { ACTION_EVENTS, ACTION_CLIPS, LOCO_CLIPS } from '../../data/animations.js';

const FADE = 0.2; // crossfade par défaut entre états de locomotion (s)

/*
  Contrôleur glTF : AnimationMixer + machine à états de locomotion
  (idle / marche / footing / sprint / saut / chute / réception / nage / planeur / garde / étourdi / mort)
  avec crossfades, et actions ponctuelles (attaques, esquive, sorts, réactions) jouées par-dessus.
*/
class GltfAnimController extends AnimationController {
  constructor(model) {
    super();
    this.mixer = new THREE.AnimationMixer(model);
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
    if (l.mode === 'swim') return l.speed > 0.5 ? 'swim' : 'swimIdle';
    if (l.mode === 'glide') return 'glide';
    if (l.mode === 'air') return l.vy > 2 && this.prevMode !== 'air' ? 'jumpStart' : (this.baseKey === 'jumpStart' && this.base?.isRunning() ? 'jumpStart' : 'fall');
    if (this.landT > 0) return 'land';
    if (l.stunned) return 'stunned';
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

  _onPlay(name) {
    const a = this._action(ACTION_CLIPS[name]);
    if (!a) return;
    const ev = ACTION_EVENTS[name] || { duration: 0.3 };
    a.reset();
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
    // Le clip est joué pour durer exactement la durée de l'action (événements cohérents)
    a.timeScale = a.getClip().duration / ev.duration;
    a.setEffectiveWeight(1);
    a.play();
    const from = this.oneShot && this.oneShot !== a ? this.oneShot : this.base;
    if (from) a.crossFadeFrom(from, 0.06, false);
    this.oneShot = a;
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
    };
    this.anim = new GltfAnimController(model);
  }
  setFlash(k) { for (const m of this.mats) m.emissive.setScalar(k * 0.6); }
  dispose() { for (const m of this.mats) m.dispose(); this.anim.mixer.stopAllAction(); }
}
