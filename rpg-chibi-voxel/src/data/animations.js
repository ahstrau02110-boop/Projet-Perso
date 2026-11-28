/*
  Événements d'animation : la logique de combat ne compte plus le temps elle-même,
  elle interroge l'action en cours (ActionHandle) sur ces marqueurs.
    duration  fin de l'action (s, à vitesse 1)
    impact    [début, fin] de la fenêtre où la hitbox est active
    chain     instant à partir duquel on peut enchaîner le coup suivant
    release   instant où un projectile / sort part de la main
    iframes   [début, fin] d'invulnérabilité (esquive)
  Avec des clips glTF, `clip` donne le nom du clip à jouer et ces temps sont calés
  sur les frames du clip (marqueurs placés à la main, glTF n'ayant pas d'événements).
*/
export const ACTION_EVENTS = {
  // --- Rig chibi (mobs, en attendant l'étape 4) : temps en secondes, vitesse 1 ---
  slash1: { duration: 0.34, impact: [0.1, 0.22], chain: 0.18 },
  slash2: { duration: 0.34, impact: [0.1, 0.22], chain: 0.18 },
  slam: { duration: 0.5, impact: [0.24, 0.34], chain: 0.5 },
  counter: { duration: 0.42, impact: [0.08, 0.26], chain: 0.42, dash: [0, 0.14] },
  throw: { duration: 0.3, release: 0.11 },
  roll: { duration: 0.42, iframes: [0, 0.32] },
  hurt: { duration: 0.35 },

  /*
    --- Personnages glTF : marqueurs en TEMPS DU CLIP (s), joués à `speed` ---
    Impacts mesurés sur les clips (extension max. de la main / du pied vers l'avant).
    layer: 'upper' = haut du corps seulement (les jambes gardent la locomotion).
  */
  // Poings
  jab: { clip: 'Punch_Jab', speed: 1.35, impact: [0.19, 0.29], chain: 0.3, end: 0.62 },
  cross: { clip: 'Punch_Cross', speed: 1.35, impact: [0.3, 0.41], chain: 0.42, end: 0.74 },
  hook: { clip: 'Melee_Hook', speed: 0.95, impact: [0.22, 0.32], chain: 0.47, end: 0.47 },
  // Pieds (clips créés par images-clés, src/data/authoredClips.js)
  kickFront: { clip: 'Kick_Front', speed: 1.2, impact: [0.18, 0.27], chain: 0.33, end: 0.6 },
  kickRound: { clip: 'Kick_Round', speed: 1.15, impact: [0.25, 0.35], chain: 0.42, end: 0.7 },
  kickAxe: { clip: 'Kick_Axe', speed: 1.0, impact: [0.39, 0.48], chain: 0.8, end: 0.8 },
  // Épée
  swordA: { clip: 'Sword_Regular_A', speed: 1.2, impact: [0.18, 0.29], chain: 0.3, end: 0.43 },
  swordB: { clip: 'Sword_Regular_B', speed: 1.2, impact: [0.19, 0.31], chain: 0.34, end: 0.53 },
  swordC: { clip: 'Sword_Attack', speed: 1.15, impact: [0.38, 0.5], chain: 0.95, end: 0.95 },
  // Bâton (clips d'épée, plus amples)
  staffA: { clip: 'Sword_Regular_B', speed: 1.05, impact: [0.18, 0.33], chain: 0.36, end: 0.53 },
  staffB: { clip: 'Sword_Regular_A', speed: 1.05, impact: [0.17, 0.3], chain: 0.32, end: 0.43 },
  staffC: { clip: 'Sword_Attack', speed: 1.0, impact: [0.36, 0.52], chain: 0.95, end: 0.95 },
  // Lames jumelles (rapides) + tourbillon
  bladeA: { clip: 'Sword_Regular_A', speed: 1.5, impact: [0.17, 0.29], chain: 0.27, end: 0.43 },
  bladeB: { clip: 'Sword_Regular_B', speed: 1.5, impact: [0.18, 0.31], chain: 0.3, end: 0.53 },
  bladeC: { clip: 'Sword_Regular_C', speed: 1.3, impact: [0.35, 0.95], chain: 1.2, end: 1.2 },
  // Lance : estocs (clip créé par images-clés) + ruée perforante
  spearA: { clip: 'Spear_Thrust', speed: 1.2, impact: [0.16, 0.26], chain: 0.3, end: 0.5 },
  spearB: { clip: 'Spear_Thrust', speed: 1.4, impact: [0.16, 0.26], chain: 0.3, end: 0.5 },
  spearC: { clip: 'Spear_Thrust', speed: 1.0, dash: [0.02, 0.2], impact: [0.15, 0.3], chain: 0.5, end: 0.5 },
  // Sorts (haut du corps)
  cast: { clip: 'Spell_Simple_Shoot', speed: 1.3, release: 0.06, end: 0.5, layer: 'upper' },
  castWide: { clip: 'OverhandThrow', speed: 1.6, release: 0.38, end: 0.9, layer: 'upper' },
  // Riposte (après contre parfait) : ruée puis coup tournant
  counterKick: { clip: 'Kick_Round', speed: 1.5, dash: [0, 0.2], impact: [0.22, 0.36], chain: 0.7, end: 0.7 },
  counterSlash: { clip: 'Sword_Dash', speed: 1.6, dash: [0, 0.25], impact: [0.26, 0.4], chain: 0.9, end: 0.9 },
  // Saisie / projection
  grab: { clip: 'Grab', speed: 1.3, impact: [0.1, 0.22], end: 0.35 },
  hurl: { clip: 'OverhandThrow', speed: 1.4, release: 0.38, end: 0.95 },
  // Techniques / sorts (haut du corps)
  ki: { clip: 'Spell_Simple_Shoot', speed: 1.2, release: 0.06, end: 0.5, layer: 'upper' },
  charge: { clip: 'Spell_Simple_Enter', speed: 1, end: 0.53, layer: 'upper' },
  chargeHold: { clip: 'Spell_Simple_Idle_Loop', speed: 1, end: 999, layer: 'upper', loop: true },
  beam: { clip: 'Spell_Simple_Idle_Loop', speed: 1, end: 999, layer: 'upper', loop: true },
  // Esquives (invulnérables pendant iframes)
  dodgeFwd: { clip: 'Roll', speed: 1.7, iframes: [0, 0.6], end: 1.1 },
  dodgeBack: { clip: 'Dodge_Back', speed: 1, iframes: [0, 0.28], end: 0.45 },
  dodgeLeft: { clip: 'Dodge_Left', speed: 1, iframes: [0, 0.28], end: 0.45 },
  dodgeRight: { clip: 'Dodge_Right', speed: 1, iframes: [0, 0.28], end: 0.45 },
  // Réactions aux coups (directionnelles) et K.O.
  hitFront: { clip: 'Hit_Chest', speed: 1, end: 0.33 },
  hitBack: { clip: 'Hit_Back', speed: 1, end: 0.4 },
  hitLeft: { clip: 'Hit_Left', speed: 1, end: 0.4 },
  hitRight: { clip: 'Hit_Right', speed: 1, end: 0.4 },
  hitHeavy: { clip: 'Hit_Head', speed: 0.9, end: 0.43 },
  knockback: { clip: 'Hit_Knockback', speed: 1, end: 0.83 },
  getUp: { clip: 'LayToIdle', speed: 1.3, end: 1.53 },

  // Ennemis : pendant l'armé le clip est joué au ralenti jusqu'à `impact`,
  // puis à vitesse normale au déclenchement (anticipation lisible)
  mobJab: { clip: 'Punch_Jab', speed: 1.2, impact: [0.2, 0.3], end: 0.62 },
  mobCross: { clip: 'Punch_Cross', speed: 1.2, impact: [0.3, 0.41], end: 0.74 },
  mobHook: { clip: 'Melee_Hook', speed: 1, impact: [0.22, 0.32], end: 0.47 },
  mobDash: { clip: 'Shield_Dash', speed: 1.2, impact: [0.23, 0.4], end: 1.1 },
  mobThrow: { clip: 'OverhandThrow', speed: 1.3, impact: [0.36, 0.42], end: 0.95 },
  mobLeap: { clip: 'NinjaJump_Start', speed: 1, impact: [0.45, 0.55], end: 0.97 },
  // Duellistes : coups variés (même principe d'anticipation au ralenti)
  mobKickF: { clip: 'Kick_Front', speed: 1.1, impact: [0.18, 0.27], end: 0.6 },
  mobKickR: { clip: 'Kick_Round', speed: 1.05, impact: [0.25, 0.35], end: 0.7 },
  mobKickAxe: { clip: 'Kick_Axe', speed: 0.95, impact: [0.39, 0.48], end: 0.8 },
  mobSwordA: { clip: 'Sword_Regular_A', speed: 1.05, impact: [0.18, 0.29], end: 0.43 },
  mobSwordB: { clip: 'Sword_Regular_B', speed: 1.05, impact: [0.19, 0.31], end: 0.53 },
  mobSwordHeavy: { clip: 'Sword_Attack', speed: 1.0, impact: [0.38, 0.5], end: 0.95 },
  mobSpin: { clip: 'Sword_Regular_C', speed: 1.2, impact: [0.35, 0.9], end: 1.2 },
  mobSpear: { clip: 'Spear_Thrust', speed: 1.0, impact: [0.16, 0.26], end: 0.5 },
  mobStaff: { clip: 'Sword_Regular_B', speed: 0.95, impact: [0.18, 0.33], end: 0.53 },
  mobPalm: { clip: 'OverhandThrow', speed: 1.3, impact: [0.36, 0.44], end: 0.95 },
  mobDashStrike: { clip: 'Sword_Dash', speed: 1.3, impact: [0.26, 0.45], end: 0.9 },
  duelGuard: { clip: 'Guard_Fists', speed: 1, end: 0.45 },
  knockdown: { clip: 'Hit_Knockback', speed: 1, end: 999 }, // reste au sol (dernière image) jusqu'au relevé
  mobSlam: { clip: 'Kick_Axe', speed: 1, impact: [0.39, 0.48], end: 0.8 },
};

/*
  États de locomotion → clips glTF (Universal Animation Library, Quaternius).
*/
// Locomotion : clip + vitesse (m/s) à laquelle le clip est « calé » (évite le patinage)
export const LOCO_CLIPS = {
  idle: { clip: 'Idle_Loop' },
  walk: { clip: 'Walk_Loop', speed: 1.5 },
  jog: { clip: 'Jog_Fwd_Loop', speed: 3.8 },
  sprint: { clip: 'Sprint_Loop', speed: 6.6 },
  jumpStart: { clip: 'Jump_Start', once: true, timeScale: 1.8 },
  fall: { clip: 'Jump_Loop' },
  land: { clip: 'Jump_Land', once: true, timeScale: 2.2 },
  glide: { clip: 'NinjaJump_Idle_Loop' },
  swimIdle: { clip: 'Swim_Idle_Loop' },
  swim: { clip: 'Swim_Fwd_Loop', speed: 2.6 },
  guard: { clip: 'Guard_Fists' },
  // Déplacements en garde face à l'adversaire (duel)
  strafeL: { clip: 'Strafe_Left', speed: 1.4 },
  strafeR: { clip: 'Strafe_Right', speed: 1.4 },
  back: { clip: 'Walk_Back', speed: 1.3 },
  advance: { clip: 'Walk_Guard', speed: 1.3 },
  guardSword: { clip: 'Sword_Block', once: true },
  victory: { clip: 'Dance_Loop' },
  stunned: { clip: 'Idle_No_Loop' },
  dead: { clip: 'Death01', once: true },
};
