/*
  Clips d'animation créés par images-clés sur le squelette commun (absents de la bibliothèque UAL).
  Chaque image-clé donne, par os, une rotation [x, y, z] (radians) exprimée dans le repère
  « monde » du personnage (regarde vers +Z, droite = -X), appliquée à partir de la pose de base.
  Les rotations se cumulent le long de la chaîne (cuisse puis tibia...). `pelvis_pos` = décalage (m).
  Rappels : X négatif sur une cuisse = jambe vers l'avant ; X positif sur un tibia = genou plié.
*/
const GUARD = { // poings levés devant le visage (boxe)
  upperarm_r: [-0.9, 0, 0.35], lowerarm_r: [-1.9, 0, 0], upperarm_l: [-0.9, 0, -0.35], lowerarm_l: [-1.9, 0, 0],
};
const g = (o) => ({ ...GUARD, ...o });

/*
  Pas chassé vers la droite du personnage (−X), en garde : la jambe droite s'ouvre,
  se pose, puis la gauche la rejoint. Cycle de 0,7 s (~1,4 m/s à vitesse 1).
*/
const STANCE = { spine_01: [0.06, 0.12, 0] };
const strafeRight = [
  [0, g({ ...STANCE, thigh_r: [0, 0, -0.06], calf_r: [0.18, 0, 0], thigh_l: [0, 0, 0.06], calf_l: [0.18, 0, 0], pelvis_pos: [0, -0.05, 0] })],
  [0.175, g({ ...STANCE, thigh_r: [-0.25, 0, -0.42], calf_r: [0.65, 0, 0], thigh_l: [0, 0, 0.1], calf_l: [0.25, 0, 0], pelvis_pos: [0, -0.02, 0] })],
  [0.35, g({ ...STANCE, thigh_r: [0, 0, -0.3], calf_r: [0.2, 0, 0], thigh_l: [0, 0, 0.3], calf_l: [0.2, 0, 0], pelvis_pos: [0, -0.08, 0] })],
  [0.525, g({ ...STANCE, thigh_r: [0, 0, -0.1], calf_r: [0.25, 0, 0], thigh_l: [-0.25, 0, 0.12], calf_l: [0.65, 0, 0], pelvis_pos: [0, -0.03, 0] })],
  [0.7, g({ ...STANCE, thigh_r: [0, 0, -0.06], calf_r: [0.18, 0, 0], thigh_l: [0, 0, 0.06], calf_l: [0.18, 0, 0], pelvis_pos: [0, -0.05, 0] })],
];
// Symétrie gauche/droite : on échange les os _l/_r et on inverse les rotations Y et Z
function mirror(keys) {
  return keys.map(([t, pose]) => {
    const o = {};
    for (const [k, v] of Object.entries(pose)) {
      const name = k.endsWith('_r') ? k.slice(0, -2) + '_l' : k.endsWith('_l') ? k.slice(0, -2) + '_r' : k;
      o[name] = k === 'pelvis_pos' ? [-v[0], v[1], v[2]] : [v[0], -v[1], -v[2]];
    }
    return [t, o];
  });
}
// Recul en garde : petits pas arrière alternés, buste légèrement penché vers l'avant
const walkBack = [
  [0, g({ ...STANCE, thigh_l: [0.35, 0, 0], calf_l: [0.5, 0, 0], thigh_r: [-0.25, 0, 0], calf_r: [0.2, 0, 0], pelvis_pos: [0, -0.05, 0] })],
  [0.2, g({ ...STANCE, thigh_l: [0.05, 0, 0], calf_l: [0.2, 0, 0], thigh_r: [0.1, 0, 0], calf_r: [0.75, 0, 0], pelvis_pos: [0, -0.02, 0] })],
  [0.4, g({ ...STANCE, thigh_r: [0.35, 0, 0], calf_r: [0.5, 0, 0], thigh_l: [-0.25, 0, 0], calf_l: [0.2, 0, 0], pelvis_pos: [0, -0.05, 0] })],
  [0.6, g({ ...STANCE, thigh_r: [0.05, 0, 0], calf_r: [0.2, 0, 0], thigh_l: [0.1, 0, 0], calf_l: [0.75, 0, 0], pelvis_pos: [0, -0.02, 0] })],
  [0.8, g({ ...STANCE, thigh_l: [0.35, 0, 0], calf_l: [0.5, 0, 0], thigh_r: [-0.25, 0, 0], calf_r: [0.2, 0, 0], pelvis_pos: [0, -0.05, 0] })],
];
// Avancée en garde (pas glissés, garde haute)
const walkGuard = mirror(walkBack).map(([t, p]) => [t, Object.fromEntries(Object.entries(p).map(([k, v]) => [k, k.startsWith('thigh') ? [-v[0], v[1], v[2]] : v]))]);

export const AUTHORED = {
  base: 'Idle_Loop', // pose de départ échantillonnée (t = 0)
  clips: {
    Strafe_Right: { loop: true, keys: strafeRight },
    Strafe_Left: { loop: true, keys: mirror(strafeRight) },
    Walk_Back: { loop: true, keys: walkBack },
    Walk_Guard: { loop: true, keys: walkGuard },
    Guard_Fists: { loop: true, keys: [
      [0, g({ spine_01: [0.08, 0.25, 0], pelvis_pos: [0, -0.06, 0], thigh_l: [-0.25, 0, 0], calf_l: [0.35, 0, 0], thigh_r: [0.15, 0, 0], calf_r: [0.3, 0, 0] })],
      [0.6, g({ spine_01: [0.1, 0.25, 0], pelvis_pos: [0, -0.08, 0], thigh_l: [-0.28, 0, 0], calf_l: [0.4, 0, 0], thigh_r: [0.15, 0, 0], calf_r: [0.35, 0, 0] })],
      [1.2, g({ spine_01: [0.08, 0.25, 0], pelvis_pos: [0, -0.06, 0], thigh_l: [-0.25, 0, 0], calf_l: [0.35, 0, 0], thigh_r: [0.15, 0, 0], calf_r: [0.3, 0, 0] })],
    ] },
    Kick_Front: { keys: [
      [0, g({})],
      [0.12, g({ thigh_r: [-1.35, 0, 0], calf_r: [1.6, 0, 0], spine_01: [-0.15, 0, 0], pelvis_pos: [0, -0.03, 0] })],
      [0.22, g({ thigh_r: [-1.5, 0, 0], calf_r: [0.1, 0, 0], foot_r: [0.4, 0, 0], spine_01: [-0.3, 0, 0], pelvis_pos: [0, -0.02, 0.05] })],
      [0.36, g({ thigh_r: [-1.3, 0, 0], calf_r: [1.5, 0, 0], spine_01: [-0.15, 0, 0] })],
      [0.6, g({})],
    ] },
    Kick_Round: { keys: [
      [0, g({})],
      [0.15, g({ pelvis: [0, 0.6, 0], thigh_r: [-0.6, 0, -0.9], calf_r: [1.5, 0, 0], spine_01: [0, -0.3, 0.2], thigh_l: [0, 0, 0] })],
      [0.3, g({ pelvis: [0, 1.25, 0], thigh_r: [-0.4, 0, -1.45], calf_r: [0.15, 0, 0], spine_01: [0, -0.5, 0.45], foot_l: [0, 0, 0] })],
      [0.45, g({ pelvis: [0, 0.9, 0], thigh_r: [-0.5, 0, -1.0], calf_r: [1.4, 0, 0], spine_01: [0, -0.3, 0.2] })],
      [0.7, g({})],
    ] },
    Kick_Axe: { keys: [
      [0, g({})],
      [0.25, g({ thigh_r: [-2.3, 0, -0.15], calf_r: [0.1, 0, 0], spine_01: [-0.35, 0, 0], pelvis_pos: [0, 0.05, 0], thigh_l: [0.1, 0, 0] })],
      [0.42, g({ thigh_r: [-0.35, 0, 0], calf_r: [0.05, 0, 0], spine_01: [0.4, 0, 0], pelvis_pos: [0, -0.16, 0.12], thigh_l: [0.4, 0, 0], calf_l: [0.6, 0, 0] })],
      [0.55, g({ thigh_r: [-0.3, 0, 0], calf_r: [0.3, 0, 0], spine_01: [0.35, 0, 0], pelvis_pos: [0, -0.18, 0.1], thigh_l: [0.4, 0, 0], calf_l: [0.6, 0, 0] })],
      [0.8, g({})],
    ] },
    Dodge_Back: { keys: [
      [0, g({})],
      [0.12, g({ spine_01: [-0.3, 0, 0], pelvis_pos: [0, -0.12, 0], thigh_l: [-0.7, 0, 0], calf_l: [1.1, 0, 0], thigh_r: [0.3, 0, 0], calf_r: [0.4, 0, 0] })],
      [0.3, g({ spine_01: [-0.15, 0, 0], pelvis_pos: [0, -0.08, 0], thigh_l: [-0.3, 0, 0], calf_l: [0.5, 0, 0] })],
      [0.45, g({})],
    ] },
    Dodge_Left: { keys: [
      [0, g({})],
      [0.12, g({ spine_01: [0, 0, -0.4], pelvis_pos: [0, -0.15, 0], thigh_r: [0, 0, -0.6], thigh_l: [-0.3, 0, -0.2], calf_l: [0.8, 0, 0] })],
      [0.3, g({ spine_01: [0, 0, -0.2], pelvis_pos: [0, -0.1, 0], thigh_r: [0, 0, -0.3] })],
      [0.45, g({})],
    ] },
    Dodge_Right: { keys: [
      [0, g({})],
      [0.12, g({ spine_01: [0, 0, 0.4], pelvis_pos: [0, -0.15, 0], thigh_l: [0, 0, 0.6], thigh_r: [-0.3, 0, 0.2], calf_r: [0.8, 0, 0] })],
      [0.3, g({ spine_01: [0, 0, 0.2], pelvis_pos: [0, -0.1, 0], thigh_l: [0, 0, 0.3] })],
      [0.45, g({})],
    ] },
    Hit_Back: { keys: [
      [0, {}], [0.08, { spine_01: [0.5, 0, 0], neck_01: [0.3, 0, 0], upperarm_r: [0.3, 0, -0.3], upperarm_l: [0.3, 0, 0.3] }], [0.4, {}],
    ] },
    Hit_Left: { keys: [
      [0, {}], [0.08, { spine_01: [0, -0.3, 0.45], neck_01: [0, 0, 0.3], upperarm_l: [0, 0, -0.5] }], [0.4, {}],
    ] },
    Hit_Right: { keys: [
      [0, {}], [0.08, { spine_01: [0, 0.3, -0.45], neck_01: [0, 0, -0.3], upperarm_r: [0, 0, 0.5] }], [0.4, {}],
    ] },
    // Estoc de lance : bras tendus vers l'avant, buste projeté
    Spear_Thrust: { keys: [
      [0, { upperarm_r: [-0.6, 0, 0.3], lowerarm_r: [-1.6, 0, 0], upperarm_l: [-0.9, 0, -0.5], lowerarm_l: [-1.0, 0, 0], spine_01: [0, 0.5, 0], thigh_l: [-0.4, 0, 0], calf_l: [0.4, 0, 0], thigh_r: [0.3, 0, 0], calf_r: [0.3, 0, 0], pelvis_pos: [0, -0.06, 0] }],
      [0.1, { upperarm_r: [-0.3, 0, 0.45], lowerarm_r: [-1.9, 0, 0], upperarm_l: [-0.8, 0, -0.5], lowerarm_l: [-1.2, 0, 0], spine_01: [-0.1, 0.7, 0], thigh_l: [-0.4, 0, 0], calf_l: [0.4, 0, 0], thigh_r: [0.3, 0, 0], calf_r: [0.3, 0, 0], pelvis_pos: [0, -0.08, -0.05] }],
      [0.2, { upperarm_r: [-1.5, 0, 0.15], lowerarm_r: [-0.1, 0, 0], upperarm_l: [-1.45, 0, -0.2], lowerarm_l: [-0.2, 0, 0], spine_01: [0.25, -0.2, 0], thigh_l: [-0.7, 0, 0], calf_l: [0.5, 0, 0], thigh_r: [0.5, 0, 0], calf_r: [0.1, 0, 0], pelvis_pos: [0, -0.12, 0.15] }],
      [0.5, { upperarm_r: [-0.6, 0, 0.3], lowerarm_r: [-1.6, 0, 0], upperarm_l: [-0.9, 0, -0.5], lowerarm_l: [-1.0, 0, 0], spine_01: [0, 0.5, 0], thigh_l: [-0.4, 0, 0], calf_l: [0.4, 0, 0], thigh_r: [0.3, 0, 0], calf_r: [0.3, 0, 0], pelvis_pos: [0, -0.06, 0] }],
    ] },
    Grab: { keys: [
      [0, g({})],
      [0.15, { upperarm_r: [-1.45, 0, 0.25], lowerarm_r: [-0.4, 0, 0], upperarm_l: [-1.45, 0, -0.25], lowerarm_l: [-0.4, 0, 0], spine_01: [0.25, 0, 0], pelvis_pos: [0, -0.05, 0.08] }],
      [0.35, { upperarm_r: [-1.2, 0, 0.35], lowerarm_r: [-0.9, 0, 0], upperarm_l: [-1.2, 0, -0.35], lowerarm_l: [-0.9, 0, 0], spine_01: [0.1, 0, 0] }],
    ] },
  },
};
