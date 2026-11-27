// Outil de dev (non utilisé par le jeu) : mesure le moment d'impact des clips
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Assets } from '../core/Assets.js';

export function analyze(names) {
  const model = clone(Assets.models.mannequin.scene);
  const mixer = new THREE.AnimationMixer(model);
  const v = new THREE.Vector3(), pv = new THREE.Vector3();
  const res = {};
  for (const n of names) {
    const clip = Assets.clips[n];
    if (!clip) { res[n] = 'absent'; continue; }
    mixer.stopAllAction();
    const a = mixer.clipAction(clip); a.reset().play();
    let best = { t: 0, d: -9, eff: '' };
    for (let t = 0; t <= clip.duration; t += 1 / 60) {
      a.time = t; mixer.update(0); model.updateMatrixWorld(true);
      model.getObjectByName('pelvis').getWorldPosition(pv);
      for (const eff of ['hand_r', 'hand_l', 'foot_r', 'foot_l']) {
        model.getObjectByName(eff).getWorldPosition(v);
        const d = v.z - pv.z;
        if (d > best.d) best = { t: +t.toFixed(3), d: +d.toFixed(2), eff };
      }
    }
    res[n] = { dur: +clip.duration.toFixed(2), ...best };
    a.stop();
  }
  return res;
}
