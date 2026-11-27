import * as THREE from 'three';

// Éclairage doux : hémisphère pastel + soleil directionnel avec ombre qui suit le joueur
export class Lighting {
  constructor(scene) {
    this.hemi = new THREE.HemisphereLight('#f4f7ff', '#b8c7a8', 1.05);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff1dc', 2.7);
    this.sunDir = new THREE.Vector3(0.5, 1, 0.35).normalize();
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const s = 24;
    Object.assign(this.sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 120 });
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.intensity = 0.6; // ombre portée ≈ palier sombre du toon
    this.sun.shadow.normalBias = 0.03;
    scene.add(this.sun, this.sun.target);
  }
  // Le soleil et son ombre suivent le joueur (texel aligné pour éviter le scintillement)
  follow(pos) {
    const step = (2 * 24) / 1024;
    const x = Math.round(pos.x / step) * step;
    const z = Math.round(pos.z / step) * step;
    this.sun.target.position.set(x, pos.y, z);
    this.sun.position.set(x, pos.y, z).addScaledVector(this.sunDir, 60);
  }
}
