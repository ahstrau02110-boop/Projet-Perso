/*
  Armes = movesets complets. Ajouter une arme : une entrée ici (le modèle 3D est choisi par `model`).
  Champs d'un coup :
    anim       animation du rig (ChibiRig ACTIONS)
    duration   durée totale (s)        active  fenêtre de la hitbox [début, fin] (s)
    damage     dégâts de base          radius  rayon de la hitbox     reach  distance devant le perso
    lunge      élan vers l'avant       cost    endurance               chain  instant où l'on peut enchaîner
    finisher   déclenche le ralenti propre à l'arme (finisherFx)
*/
export const WEAPONS = {
  epee: {
    name: 'Épée-brindille',
    model: 'sword',
    moves: [
      { anim: 'slash1', duration: 0.34, active: [0.1, 0.22], damage: 14, radius: 0.85, reach: 0.85, lunge: 2.5, cost: 10, chain: 0.18 },
      { anim: 'slash2', duration: 0.34, active: [0.1, 0.22], damage: 14, radius: 0.85, reach: 0.85, lunge: 2.5, cost: 10, chain: 0.18 },
      { anim: 'slam', duration: 0.5, active: [0.24, 0.34], damage: 28, radius: 1.25, reach: 1.0, lunge: 4.5, cost: 16, chain: 0.5, finisher: true },
    ],
    // Riposte après un contre parfait : ruée vers la cible la plus proche
    counter: { anim: 'counter', duration: 0.42, active: [0.08, 0.26], damage: 34, radius: 1.1, reach: 1.0, lunge: 0, cost: 0, chain: 0.42, finisher: true, dash: 7 },
    finisherFx: { slowmo: 0.25, duration: 0.32, callout: 'FINISH !', color: '#ffd25e' },
  },
};

// Technique de ki de base (les vrais sorts arrivent en phase 7)
export const KI_WAVE = { cost: 14, cooldown: 0.5, release: 0.11, damage: 13, speed: 20, radius: 0.3, color: '#9fe8ff' };

// Garde / contre
export const GUARD = {
  parryWindow: 0.2, // secondes après le début de la garde
  blockFactor: 0.25, // dégâts subis en garde normale
  blockCost: 8, // endurance par coup bloqué (+ 0,8 x dégâts)
  counterWindow: 0.9, // temps pour déclencher la riposte après un contre
  breakStun: 0.7, // étourdissement quand la garde casse (endurance vide)
};
