import * as THREE from 'three';

// Caméra 3e personne orbitale : lacet/tangage à la souris, zoom molette, suivi amorti
export class ThirdPersonCamera {
  constructor(camera, input) {
    this.camera = camera;
    this.input = input;
    this.yaw = Math.PI;
    this.pitch = 0.35;
    this.distance = 7;
    this.targetDistance = 7;
    this.sensitivity = 0.0025;
    this.focus = new THREE.Vector3();
    this.offsetY = 1.1; // vise un peu au-dessus des pieds (tête chibi)
    // Fonction optionnelle de collision : (from, to) -> distance max libre
    this.raycast = null;
    this.currentDist = this.distance;
  }
  update(dt, targetPos) {
    const m = this.input.mouse;
    this.yaw -= m.dx * this.sensitivity;
    this.pitch = THREE.MathUtils.clamp(this.pitch + m.dy * this.sensitivity, -0.5, 1.35);
    this.targetDistance = THREE.MathUtils.clamp(this.targetDistance + m.wheel * 0.8, 2.5, 14);
    this.distance = THREE.MathUtils.damp(this.distance, this.targetDistance, 10, dt);

    // Suivi amorti du point visé
    const goal = new THREE.Vector3(targetPos.x, targetPos.y + this.offsetY, targetPos.z);
    this.focus.x = THREE.MathUtils.damp(this.focus.x, goal.x, 14, dt);
    this.focus.y = THREE.MathUtils.damp(this.focus.y, goal.y, 8, dt);
    this.focus.z = THREE.MathUtils.damp(this.focus.z, goal.z, 14, dt);

    const cp = Math.cos(this.pitch);
    const dir = new THREE.Vector3(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
    let dist = this.distance;
    if (this.raycast) dist = Math.min(dist, this.raycast(this.focus, dir, dist));
    this.currentDist = dist;
    this.camera.position.copy(this.focus).addScaledVector(dir, dist);
    this.camera.lookAt(this.focus);
  }
  // Direction avant projetée au sol (pour un déplacement relatif à la caméra)
  forward(out = new THREE.Vector3()) {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }
  snap(targetPos) {
    this.focus.set(targetPos.x, targetPos.y + this.offsetY, targetPos.z);
  }
}
