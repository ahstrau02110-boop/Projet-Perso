import * as THREE from 'three';
import { AUTHORED } from '../../data/authoredClips.js';

/*
  Construit les AnimationClip déclarés dans src/data/authoredClips.js.
  Pour chaque os : rotation locale = P⁻¹ · D · P · L
    L = rotation locale de la pose de base, P = rotation monde du parent (pose de base),
    D = rotation demandée exprimée dans le repère monde du personnage.
  Ainsi les rotations sont intuitives (« lever la jambe vers l'avant ») quel que soit
  l'orientation interne des os du squelette.
*/
export function buildAuthoredClips(model, clips) {
  const mixer = new THREE.AnimationMixer(model);
  const base = clips[AUTHORED.base];
  const a = mixer.clipAction(base);
  a.play(); a.time = 0; mixer.update(0);
  model.updateMatrixWorld(true);

  // Pose de base : local + monde du parent pour chaque os
  const bones = [];
  model.traverse((o) => { if (o.isBone) bones.push(o); });
  const info = new Map();
  const tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3();
  for (const b of bones) {
    const pq = new THREE.Quaternion(), ps = new THREE.Vector3(1, 1, 1);
    if (b.parent) b.parent.matrixWorld.decompose(tmpP, pq, ps);
    info.set(b.name, { local: b.quaternion.clone(), pos: b.position.clone(), parentQ: pq, parentS: ps.x || 1 });
  }
  a.stop();
  mixer.uncacheRoot(model);

  const out = {};
  const D = new THREE.Quaternion(), E = new THREE.Euler(), inv = new THREE.Quaternion(), v = new THREE.Vector3();
  for (const [name, def] of Object.entries(AUTHORED.clips)) {
    const times = def.keys.map((k) => k[0]);
    const tracks = [];
    for (const b of bones) {
      const bi = info.get(b.name);
      const values = [];
      for (const [, pose] of def.keys) {
        const r = pose[b.name];
        if (r) {
          E.set(r[0], r[1], r[2], 'YXZ');
          D.setFromEuler(E);
          inv.copy(bi.parentQ).invert();
          tmpQ.copy(inv).multiply(D).multiply(bi.parentQ).multiply(bi.local);
        } else tmpQ.copy(bi.local);
        values.push(tmpQ.x, tmpQ.y, tmpQ.z, tmpQ.w);
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, values));
    }
    // Décalage du bassin (accroupi, petit bond)
    const pel = info.get('pelvis');
    if (pel && def.keys.some((k) => k[1].pelvis_pos)) {
      const values = [];
      for (const [, pose] of def.keys) {
        const d = pose.pelvis_pos || [0, 0, 0];
        v.set(d[0], d[1], d[2]).applyQuaternion(inv.copy(pel.parentQ).invert()).divideScalar(pel.parentS);
        values.push(pel.pos.x + v.x, pel.pos.y + v.y, pel.pos.z + v.z);
      }
      tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, values));
    }
    out[name] = new THREE.AnimationClip(name, times[times.length - 1], tracks);
  }
  return out;
}
