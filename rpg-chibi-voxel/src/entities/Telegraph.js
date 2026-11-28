import * as THREE from 'three';

/*
  Télégraphes d'attaque, lisibles et contrables :
  - « ! » au-dessus de la tête pendant l'armé ; il devient blanc au moment exact de l'impact
    (signal du contre parfait) ;
  - zone au sol (cercle ou couloir) qui se remplit jusqu'à l'impact.
*/
const ALERT = new THREE.MeshBasicMaterial({ color: '#ff7a59', depthTest: false, transparent: true });
const NOW = new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true });
// Coup imparable : « ! » rouge vif qui ne blanchit pas (pas de contre possible, il faut esquiver)
const DANGER = new THREE.MeshBasicMaterial({ color: '#ff1e3c', depthTest: false, transparent: true });
const barG = new THREE.CapsuleGeometry(0.06, 0.22, 4, 8);
const dotG = new THREE.SphereGeometry(0.07, 8, 6);

export class Alert {
  constructor(parent, y) {
    this.g = new THREE.Group();
    this.bar = new THREE.Mesh(barG, ALERT);
    this.bar.position.y = 0.2;
    this.dot = new THREE.Mesh(dotG, ALERT);
    this.g.add(this.bar, this.dot);
    this.g.position.y = y;
    this.g.renderOrder = 10;
    this.g.visible = false;
    parent.add(this.g);
  }
  // p = progression de l'armé (0..1)
  show(p, danger = false) {
    this.g.visible = true;
    const now = p > 0.82;
    this.bar.material = this.dot.material = danger ? DANGER : now ? NOW : ALERT;
    const s = p < 0.15 ? p / 0.15 * 1.3 : now ? 1.35 : 1 + Math.sin(p * 40) * 0.06;
    this.g.scale.setScalar(s);
  }
  hide() { this.g.visible = false; }
}

const ringMat = () => new THREE.MeshBasicMaterial({ color: '#ff7a59', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });

// Zone au sol : contour fixe + remplissage qui grandit
export class GroundZone {
  constructor(scene, shape = 'circle') {
    this.shape = shape;
    this.g = new THREE.Group();
    const geo = shape === 'circle' ? new THREE.CircleGeometry(1, 32) : new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    this.outline = new THREE.Mesh(geo, ringMat());
    this.fill = new THREE.Mesh(geo, ringMat());
    this.fill.material.opacity = 0.5;
    this.outline.rotation.x = this.fill.rotation.x = -Math.PI / 2;
    this.fill.position.y = 0.01;
    this.g.add(this.outline, this.fill);
    this.g.visible = false;
    this.g.renderOrder = 3;
    scene.add(this.g);
  }
  // Cercle : (centre, rayon) ; couloir : (départ, direction yaw, longueur, largeur)
  showCircle(pos, r, p) {
    this.g.visible = true;
    this.g.position.set(pos.x, pos.y + 0.06, pos.z);
    this.outline.scale.set(r, r, 1);
    this.fill.scale.set(r * p, r * p, 1);
  }
  showLane(pos, yaw, len, width, p) {
    this.g.visible = true;
    this.g.position.set(pos.x, pos.y + 0.06, pos.z);
    this.g.rotation.y = yaw;
    // Plan dans XY translaté sur +Y, couché : +Y local -> -Z monde ; on retourne de 180°
    this.outline.scale.set(width, -len, 1);
    this.fill.scale.set(width, -len * p, 1);
  }
  hide() { this.g.visible = false; }
  dispose(scene) {
    scene.remove(this.g);
    this.outline.material.dispose();
    this.fill.material.dispose();
    this.outline.geometry.dispose(); // géométrie partagée par outline et fill
  }
}
