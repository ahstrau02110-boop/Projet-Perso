import * as THREE from 'three';
import { toon } from '../core/ToonMaterials.js';

/*
  Armes géométriques à traits épais. Chaque arme est un groupe à attacher à la main,
  avec des repères base/tip pour la traînée de coup.
  Orientation : la lame prolonge l'avant-bras (-Y), inclinée vers l'avant.
*/
export function makeSword({ blade = '#e7e2ff', guard = '#ffcf6e', grip = '#b98a6a', length = 0.62, tilt = -1.0 } = {}) {
  const g = new THREE.Group();
  const pivot = new THREE.Group();
  pivot.rotation.x = tilt; // inclinaison vers l'avant (0 si le socket oriente déjà l'arme)
  g.add(pivot);
  const gripM = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.16, 8), toon(grip));
  gripM.position.y = 0.0;
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), toon(guard));
  pommel.position.y = 0.09;
  const guardM = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.06), toon(guard));
  guardM.position.y = -0.09;
  const bladeM = new THREE.Mesh(new THREE.BoxGeometry(0.085, length, 0.03), toon(blade));
  bladeM.position.y = -0.11 - length / 2;
  // Pointe : boîte tournée à 45°
  const tipM = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.03), toon(blade));
  tipM.rotation.z = Math.PI / 4;
  tipM.position.y = -0.11 - length;
  for (const m of [gripM, pommel, guardM, bladeM, tipM]) { m.castShadow = true; pivot.add(m); }
  g.userData.base = new THREE.Object3D();
  g.userData.base.position.y = -0.15;
  g.userData.tip = new THREE.Object3D();
  g.userData.tip.position.y = -0.13 - length;
  pivot.add(g.userData.base, g.userData.tip);
  return g;
}

/*
  Traînée de coup : ruban entre les positions successives de la base et de la pointe
  de la lame, qui s'estompe. Géométrie mise à jour en place (pas d'allocation par frame).
*/
const N = 14;
export class SwingTrail {
  constructor(scene, color = '#ffffff') {
    this.pts = [];
    this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(N * 2 * 3);
    this.alpha = new Float32Array(N * 2);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < N - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
    this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color(color) } },
      vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uColor; varying float vA; void main(){ gl_FragColor = vec4(uColor, vA * 0.75); }',
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
    this.active = false;
  }
  update(base, tip, active) {
    const b = new THREE.Vector3(), t = new THREE.Vector3();
    base.getWorldPosition(b);
    tip.getWorldPosition(t);
    if (active) this.pts.unshift([b, t]);
    else if (this.pts.length) this.pts.pop(); // vidage progressif
    if (this.pts.length > N) this.pts.length = N;
    const n = this.pts.length;
    for (let i = 0; i < N; i++) {
      const p = this.pts[Math.min(i, n - 1)];
      const a = n > 1 && i < n ? (1 - i / (n - 1)) : 0;
      for (let j = 0; j < 2; j++) {
        const v = p ? p[j] : b;
        this.pos.set([v.x, v.y, v.z], (i * 2 + j) * 3);
        this.alpha[i * 2 + j] = a * (j ? 1 : 0.2);
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.alpha.needsUpdate = true;
    this.mesh.visible = n > 1;
  }
}

/*
  Autres armes (formes simples, traits épais). Toutes s'orientent comme l'épée :
  l'axe -Y de l'arme suit l'axe des jointures du poing (socket weapon_r / weapon_l).
  userData.base / userData.tip : repères pour la traînée et la hitbox « blade ».
*/
function markers(g, baseY, tipY) {
  g.userData.base = new THREE.Object3D(); g.userData.base.position.y = baseY;
  g.userData.tip = new THREE.Object3D(); g.userData.tip.position.y = tipY;
  g.add(g.userData.base, g.userData.tip);
  return g;
}

export function makeStaff({ wood = '#a9825f', ring = '#ffd25e' } = {}) {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.8, 8), toon(wood));
  shaft.position.y = -0.1;
  g.add(shaft);
  for (const y of [0.75, -0.95]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.1, 8), toon(ring));
    r.position.y = y;
    g.add(r);
  }
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return markers(g, -0.3, -1.0);
}

export function makeSpear({ wood = '#8a6448', blade = '#e7e2ff', tassel = '#ff8f6a' } = {}) {
  const g = new THREE.Group();
  // Tenue au tiers arrière : la hampe dépasse un peu derrière la main
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 2.0, 8), toon(wood));
  shaft.position.y = -0.45;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.32, 4), toon(blade));
  tip.rotation.x = Math.PI; // pointe vers -Y
  tip.position.y = -1.6;
  const t = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), toon(tassel));
  t.position.y = -1.4;
  g.add(shaft, tip, t);
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return markers(g, -0.9, -1.75);
}

// Gant de fer : coque arrondie autour du poing (socket de la main)
export function makeGlove({ color = '#b9c2d6', band = '#ff8f6a' } = {}) {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), toon(color));
  shell.scale.set(1.25, 1, 1.1);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.06, 10), toon(band));
  cuff.position.y = 0.0;
  cuff.rotation.z = Math.PI / 2;
  g.add(shell, cuff);
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return g;
}

// Construit le(s) modèle(s) d'une arme : { right, left } (null si mains nues)
export function buildWeaponModel(model) {
  switch (model) {
    case 'sword': return { right: makeSword({ tilt: 0 }) };
    case 'staff': return { right: makeStaff() };
    case 'spear': return { right: makeSpear(), socket: 'pole_r' };
    case 'blades': return { right: makeSword({ tilt: 0, length: 0.42, blade: '#cfe9ff' }), left: makeSword({ tilt: 0, length: 0.42, blade: '#cfe9ff' }) };
    case 'gloves': return { right: makeGlove(), left: makeGlove(), onHands: true };
    default: return {};
  }
}
