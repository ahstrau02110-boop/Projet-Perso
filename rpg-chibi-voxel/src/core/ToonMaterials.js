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

/*
  Ombres propres pour le toon : l'ombre portée du soleil n'est appliquée que sur les faces
  tournées vers lui (fondu sur les angles rasants). Les faces dos au soleil sont déjà au
  palier sombre : on supprime ainsi l'acné et le « peigne » sur les parois voxel.
*/
const SHADOW_LINE = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]';
const lightsChunk = THREE.ShaderChunk.lights_fragment_begin.replace(
  SHADOW_LINE,
  'directLight.color *= ( directLight.visible && receiveShadow && dot( geometryNormal, directLight.direction ) > 0.0 ) ? '
  + 'mix( 1.0, getShadow( directionalShadowMap[ i ]',
).replace(
  'vDirectionalShadowCoord[ i ] ) : 1.0;',
  'vDirectionalShadowCoord[ i ] ), smoothstep( 0.0, 0.25, dot( geometryNormal, directLight.direction ) ) ) : 1.0;',
);
if (lightsChunk === THREE.ShaderChunk.lights_fragment_begin) console.warn('Patch ombres toon non appliqué');

export function patchToon(mat) {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', lightsChunk);
  };
  mat.customProgramCacheKey = () => 'toon-shadow-v1';
  return mat;
}

const cache = new Map();
// Matériau toon partagé par couleur (évite de multiplier les programmes/uniforms)
export function toon(color, opts = {}) {
  const key = `${color}|${JSON.stringify(opts)}`;
  if (!cache.has(key)) {
    cache.set(key, patchToon(new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), ...opts })));
  }
  return cache.get(key);
}
