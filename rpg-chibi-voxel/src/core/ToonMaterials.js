import * as THREE from 'three';

// Rampe d'ombrage toon à 3 paliers (ombre / mi-teinte / lumière)
let gradient = null;
export function toonGradient() {
  if (gradient) return gradient;
  const data = new Uint8Array([110, 190, 255]);
  gradient = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
  gradient.generateMipmaps = false;
  gradient.needsUpdate = true;
  return gradient;
}

const cache = new Map();
// Matériau toon partagé par couleur (évite de multiplier les programmes/uniforms)
export function toon(color, opts = {}) {
  const key = `${color}|${JSON.stringify(opts)}`;
  if (!cache.has(key)) {
    cache.set(key, new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), shadowSide: THREE.FrontSide, ...opts }));
  }
  return cache.get(key);
}
