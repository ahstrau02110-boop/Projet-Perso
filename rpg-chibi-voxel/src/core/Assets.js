import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { buildAuthoredClips } from '../entities/character/buildAuthoredClips.js';

/*
  Chargement des assets glTF (Universal Animation Library de Quaternius, CC0) :
  - modèles skinnés (squelette humanoïde commun) → Assets.models[nom]
  - clips d'animation de toutes les bibliothèques → Assets.clips[nomDuClip]
  Les pistes de translation de l'os racine sont retirées (déplacement géré par le jeu).
*/
const BASE = `${import.meta.env.BASE_URL}assets/`;
const SOURCES = [
  { file: 'animations/UAL1_Standard.glb', model: 'mannequin', clips: true },
  { file: 'animations/UAL2_Standard.glb', clips: true },
  { file: 'animations/Mannequin_F.glb', model: 'mannequin_f' },
];

export const Assets = { models: {}, clips: {}, ready: false };

/*
  Charge un .glb ; si l'hébergement ne sert pas ce type de fichier, repli sur une copie
  encodée en base64 dans un .json ({ "glb": "..." }) produite à la publication.
*/
async function loadGlb(loader, url) {
  try {
    // Version publiée : window.__PACKED_ASSETS indique que seules les copies .json existent
    if (window.__PACKED_ASSETS) throw new Error('packed');
    const r = await fetch(url);
    if (!r.ok) throw new Error(r.status);
    return await loader.parseAsync(await r.arrayBuffer(), '');
  } catch {
    const j = await (await fetch(`${url}.json`)).json();
    const bin = Uint8Array.from(atob(j.glb), (c) => c.charCodeAt(0));
    return loader.parseAsync(bin.buffer, '');
  }
}

export async function loadAssets(onProgress = () => {}) {
  const loader = new GLTFLoader();
  let done = 0;
  await Promise.all(SOURCES.map(async (src) => {
    const gltf = await loadGlb(loader, BASE + src.file);
    if (src.model) Assets.models[src.model] = gltf;
    if (src.clips) {
      for (const clip of gltf.animations) {
        if (Assets.clips[clip.name]) continue;
        clip.tracks = clip.tracks.filter((t) => t.name !== 'root.position');
        Assets.clips[clip.name] = clip;
      }
    }
    onProgress(++done / SOURCES.length);
  }));
  // Clips créés par images-clés (coups de pied, esquives latérales, réactions, saisie...)
  Object.assign(Assets.clips, buildAuthoredClips(cloneSkinned(Assets.models.mannequin.scene), Assets.clips));
  Assets.ready = true;
  return Assets;
}

// Hauteur (m) d'un modèle, mesurée sur sa boîte englobante en pose de repos
export function modelHeight(gltf) {
  const box = new THREE.Box3().setFromObject(gltf.scene);
  return box.max.y - box.min.y;
}
