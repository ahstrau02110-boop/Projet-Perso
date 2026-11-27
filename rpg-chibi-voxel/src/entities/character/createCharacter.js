import { ChibiCharacter } from './ChibiCharacter.js';

/*
  Fabrique : choisit l'implémentation selon def.model.
    'chibi' (défaut) → rig procédural
    'gltf'           → modèle skinné + AnimationMixer (étape 2 du changement de DA)
*/
export function createCharacter(def = {}) {
  switch (def.model || 'chibi') {
    case 'chibi': return new ChibiCharacter(def);
    default: throw new Error(`Modèle de personnage inconnu : ${def.model}`);
  }
}
