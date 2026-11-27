import { ChibiCharacter } from './ChibiCharacter.js';
import { GltfCharacter } from './GltfCharacter.js';

/*
  Fabrique : choisit l'implémentation selon def.model.
    'chibi' (défaut) → rig procédural
    'gltf'           → modèle skinné + AnimationMixer (Assets chargés au démarrage)
*/
export function createCharacter(def = {}) {
  switch (def.model || 'chibi') {
    case 'chibi': return new ChibiCharacter(def);
    case 'gltf': return new GltfCharacter(def);
    default: throw new Error(`Modèle de personnage inconnu : ${def.model}`);
  }
}
