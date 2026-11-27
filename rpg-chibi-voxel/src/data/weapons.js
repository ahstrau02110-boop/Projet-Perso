/*
  Armes = movesets complets. Ajouter une arme : une entrée ici (le modèle 3D est choisi par `model`).
  Champs d'un coup :
    anim       action d'animation (timings d'impact / enchaînement : src/data/animations.js)
    effector   os qui porte la hitbox pendant l'impact (hand_l, hand_r, foot_r, blade)
    damage     dégâts de base          radius  rayon de la hitbox     reach  repli si pas d'os
    lunge      élan max vers l'avant   cost    endurance               range  distance d'arrêt (magnétisme)
    finisher   déclenche le ralenti propre à l'arme (finisherFx)
    dash       ruée (vitesse) pendant la fenêtre 'dash' de l'animation
*/
export const WEAPONS = {
  poings: {
    name: 'Poings nus',
    model: null,
    // Clic gauche : jab, cross, crochet (finisher)
    moves: [
      { anim: 'jab', effector: 'hand_l', damage: 11, radius: 0.6, reach: 0.8, lunge: 2.5, cost: 7, range: 1.05 },
      { anim: 'cross', effector: 'hand_r', damage: 13, radius: 0.6, reach: 0.85, lunge: 2.5, cost: 8, range: 1.05 },
      { anim: 'hook', effector: 'hand_r', damage: 24, radius: 0.75, reach: 0.9, lunge: 4, cost: 13, range: 1.0, finisher: true },
    ],
    // F : coup de pied avant, circulaire, hache (finisher)
    kicks: [
      { anim: 'kickFront', effector: 'foot_r', damage: 14, radius: 0.65, reach: 1.0, lunge: 2.5, cost: 10, range: 1.2 },
      { anim: 'kickRound', effector: 'foot_r', damage: 16, radius: 0.75, reach: 1.0, lunge: 3, cost: 11, range: 1.2 },
      { anim: 'kickAxe', effector: 'foot_r', damage: 30, radius: 0.9, reach: 1.0, lunge: 3.5, cost: 16, range: 1.15, finisher: true },
    ],
    counter: { anim: 'counterKick', effector: 'foot_r', damage: 34, radius: 0.9, reach: 1.0, lunge: 0, cost: 0, finisher: true, dash: 7 },
    finisherFx: { slowmo: 0.25, duration: 0.32, callout: 'FINISH !', color: '#ffd25e' },
  },
  epee: {
    name: 'Épée-brindille',
    model: 'sword',
    moves: [
      { anim: 'swordA', effector: 'blade', damage: 15, radius: 0.7, reach: 1.1, lunge: 2.5, cost: 10, range: 1.3 },
      { anim: 'swordB', effector: 'blade', damage: 15, radius: 0.7, reach: 1.1, lunge: 2.5, cost: 10, range: 1.3 },
      { anim: 'swordC', effector: 'blade', damage: 30, radius: 1.0, reach: 1.2, lunge: 4.5, cost: 16, range: 1.3, finisher: true },
    ],
    kicks: null, // rempli plus bas : mêmes coups de pied qu'à mains nues
    counter: { anim: 'counterSlash', effector: 'blade', damage: 38, radius: 1.0, reach: 1.1, lunge: 0, cost: 0, finisher: true, dash: 7 },
    finisherFx: { slowmo: 0.2, duration: 0.4, callout: 'TRANCHÉ !', color: '#d3b5ff' },
  },
};
WEAPONS.epee.kicks = WEAPONS.poings.kicks;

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
