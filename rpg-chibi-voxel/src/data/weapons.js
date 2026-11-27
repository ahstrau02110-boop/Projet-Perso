/*
  Armes = movesets complets. Ajouter une arme : une entrée ici (le modèle 3D est choisi par `model`).
  Champs d'un coup :
    anim       action d'animation (timings d'impact / enchaînement : src/data/animations.js)
    effector   os qui porte la hitbox pendant l'impact (hand_l, hand_r, foot_r, blade = pointe de l'arme, body = autour du perso)
    damage     dégâts de base          radius  rayon de la hitbox     reach  repli si pas d'os
    lunge      élan max vers l'avant   cost    endurance               range  distance d'arrêt (magnétisme)
    finisher   déclenche le ralenti propre à l'arme (finisherFx)
    dash       ruée (vitesse) pendant la fenêtre 'dash' de l'animation
*/
const KICKS = [
  { anim: 'kickFront', effector: 'foot_r', damage: 14, radius: 0.65, reach: 1.0, lunge: 2.5, cost: 10, range: 1.2 },
  { anim: 'kickRound', effector: 'foot_r', damage: 16, radius: 0.75, reach: 1.0, lunge: 3, cost: 11, range: 1.2 },
  { anim: 'kickAxe', effector: 'foot_r', damage: 30, radius: 0.9, reach: 1.0, lunge: 3.5, cost: 16, range: 1.15, finisher: true },
];

/*
  Champs d'arme :
    name, icon, rarity, desc     affichage (récompenses, inventaire)
    model                        modèle 3D (src/entities/Weapons.js) ou null
    moves / kicks / counter      movesets (clic gauche / F / riposte)
    finisherFx                   ralenti propre à l'arme : { slowmo, duration, callout, color, shockwave? }
  speed (dans un coup)           multiplicateur de vitesse d'animation propre à l'arme
*/
export const WEAPONS = {
  poings: {
    name: 'Poings nus', icon: '✊', rarity: 'commun', desc: 'Jab, cross, crochet. Rapide et précis.',
    model: null,
    moves: [
      { anim: 'jab', effector: 'hand_l', damage: 11, radius: 0.6, reach: 0.8, lunge: 2.5, cost: 7, range: 1.05 },
      { anim: 'cross', effector: 'hand_r', damage: 13, radius: 0.6, reach: 0.85, lunge: 2.5, cost: 8, range: 1.05 },
      { anim: 'hook', effector: 'hand_r', damage: 24, radius: 0.75, reach: 0.9, lunge: 4, cost: 13, range: 1.0, finisher: true },
    ],
    kicks: KICKS,
    counter: { anim: 'counterKick', effector: 'foot_r', damage: 34, radius: 0.9, reach: 1.0, lunge: 0, cost: 0, finisher: true, dash: 7 },
    finisherFx: { slowmo: 0.25, duration: 0.32, callout: 'FINISH !', color: '#ffd25e' },
  },
  gants: {
    name: 'Gants de fer', icon: '🥊', rarity: 'rare', desc: 'Coups lourds et plus lents. Le crochet final libère une onde de choc.',
    model: 'gloves',
    moves: [
      { anim: 'jab', effector: 'hand_l', damage: 16, radius: 0.65, reach: 0.8, lunge: 2.5, cost: 9, range: 1.05, speed: 0.85 },
      { anim: 'cross', effector: 'hand_r', damage: 19, radius: 0.65, reach: 0.85, lunge: 2.5, cost: 10, range: 1.05, speed: 0.85 },
      { anim: 'hook', effector: 'hand_r', damage: 34, radius: 0.8, reach: 0.9, lunge: 4, cost: 15, range: 1.0, finisher: true, speed: 0.8 },
    ],
    kicks: KICKS,
    counter: { anim: 'counterKick', effector: 'foot_r', damage: 40, radius: 0.9, reach: 1.0, lunge: 0, cost: 0, finisher: true, dash: 7 },
    finisherFx: { slowmo: 0.15, duration: 0.4, callout: 'IMPACT !', color: '#ff8f6a', shockwave: { radius: 3.2, damage: 18 } },
  },
  epee: {
    name: 'Épée-brindille', icon: '🗡️', rarity: 'rare', desc: 'Taillades amples, finisher plongeant.',
    model: 'sword',
    moves: [
      { anim: 'swordA', effector: 'blade', damage: 15, radius: 0.7, reach: 1.1, lunge: 2.5, cost: 10, range: 1.3 },
      { anim: 'swordB', effector: 'blade', damage: 15, radius: 0.7, reach: 1.1, lunge: 2.5, cost: 10, range: 1.3 },
      { anim: 'swordC', effector: 'blade', damage: 30, radius: 1.0, reach: 1.2, lunge: 4.5, cost: 16, range: 1.3, finisher: true },
    ],
    kicks: KICKS,
    counter: { anim: 'counterSlash', effector: 'blade', damage: 38, radius: 1.0, reach: 1.1, lunge: 0, cost: 0, finisher: true, dash: 7 },
    finisherFx: { slowmo: 0.2, duration: 0.4, callout: 'TRANCHÉ !', color: '#d3b5ff' },
  },
  baton: {
    name: 'Bâton du pèlerin', icon: '🦯', rarity: 'rare', desc: 'Grande allonge, balayages larges.',
    model: 'staff',
    moves: [
      { anim: 'staffA', effector: 'blade', damage: 13, radius: 0.95, reach: 1.5, lunge: 2, cost: 9, range: 1.7 },
      { anim: 'staffB', effector: 'blade', damage: 13, radius: 0.95, reach: 1.5, lunge: 2, cost: 9, range: 1.7 },
      { anim: 'staffC', effector: 'blade', damage: 28, radius: 1.4, reach: 1.6, lunge: 3.5, cost: 15, range: 1.7, finisher: true },
    ],
    kicks: KICKS,
    counter: { anim: 'counterSlash', effector: 'blade', damage: 34, radius: 1.3, reach: 1.5, lunge: 0, cost: 0, finisher: true, dash: 7 },
    finisherFx: { slowmo: 0.3, duration: 0.35, callout: 'BALAYÉ !', color: '#bdeed3', shockwave: { radius: 2.4, damage: 10 } },
  },
  lames: {
    name: 'Lames jumelles', icon: '⚔️', rarity: 'epique', desc: 'Quatre coups très rapides, tourbillon final.',
    model: 'blades',
    moves: [
      { anim: 'bladeA', effector: 'blade', damage: 9, radius: 0.7, reach: 1.0, lunge: 3, cost: 6, range: 1.2 },
      { anim: 'bladeB', effector: 'blade', damage: 9, radius: 0.7, reach: 1.0, lunge: 3, cost: 6, range: 1.2 },
      { anim: 'bladeA', effector: 'blade', damage: 10, radius: 0.7, reach: 1.0, lunge: 3, cost: 6, range: 1.2 },
      { anim: 'bladeC', effector: 'body', damage: 26, radius: 1.6, reach: 0.4, lunge: 2, cost: 15, range: 1.2, finisher: true },
    ],
    kicks: KICKS,
    counter: { anim: 'counterSlash', effector: 'blade', damage: 36, radius: 1.0, reach: 1.1, lunge: 0, cost: 0, finisher: true, dash: 8 },
    finisherFx: { slowmo: 0.35, duration: 0.5, callout: 'TOURBILLON !', color: '#9fe8ff' },
  },
  lance: {
    name: 'Lance du vent', icon: '🔱', rarity: 'epique', desc: 'Estocs à longue portée, ruée perforante en finisher.',
    model: 'spear',
    moves: [
      { anim: 'spearA', effector: 'blade', damage: 15, radius: 0.6, reach: 1.9, lunge: 2.5, cost: 9, range: 2.0 },
      { anim: 'spearB', effector: 'blade', damage: 15, radius: 0.6, reach: 1.9, lunge: 2.5, cost: 9, range: 2.0 },
      { anim: 'spearC', effector: 'blade', damage: 32, radius: 0.9, reach: 2.0, lunge: 0, cost: 16, range: 2.0, finisher: true, dash: 9 },
    ],
    kicks: KICKS,
    counter: { anim: 'spearC', effector: 'blade', damage: 40, radius: 0.9, reach: 2.0, lunge: 0, cost: 0, finisher: true, dash: 9 },
    finisherFx: { slowmo: 0.2, duration: 0.35, callout: 'PERCÉ !', color: '#ffe27a' },
  },
};
for (const [id, w] of Object.entries(WEAPONS)) w.id = id;

// Technique de ki de base (les vrais sorts arrivent en phase 7)
export const KI_WAVE = { cost: 14, cooldown: 0.5, damage: 13, speed: 20, radius: 0.3, color: '#9fe8ff' };

// Garde / contre
export const GUARD = {
  parryWindow: 0.2, // secondes après le début de la garde
  blockFactor: 0.25, // dégâts subis en garde normale
  blockCost: 8, // endurance par coup bloqué (+ 0,8 x dégâts)
  counterWindow: 0.9, // temps pour déclencher la riposte après un contre
  breakStun: 0.7, // étourdissement quand la garde casse (endurance vide)
};
