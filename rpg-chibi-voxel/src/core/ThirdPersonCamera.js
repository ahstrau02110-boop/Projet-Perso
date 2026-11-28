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
    this.offsetY = 1.1;
    this.shoulder = 0.6;
    this.pivot = new THREE.Vector3(); // vise un peu au-dessus des pieds (tête chibi)
    // Fonction optionnelle de collision : (from, to) -> distance max libre
    this.raycast = null;
    this.currentDist = this.distance;
    this.trauma = 0; // secousse (0..1), décroît seule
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
    // Vue « par-dessus l'épaule » : décalage latéral pour que la grosse tête ne cache pas la cible
    const side = this.shoulder * Math.min(1, this.distance / 4);
    const pivot = this.pivot.copy(this.focus);
    pivot.x += Math.cos(this.yaw) * side;
    pivot.z -= Math.sin(this.yaw) * side;
    let dist = this.distance;
    if (this.raycast) dist = Math.min(dist, this.raycast(pivot, dir, dist));
    this.currentDist = dist;
    this.camera.position.copy(pivot).addScaledVector(dir, dist);
    this.camera.lookAt(pivot);
    if (this.fovKick > 0.01) {
      this.fovKick *= Math.exp(-dt * 5);
      this.camera.fov = 60 - this.fovKick;
      this.camera.updateProjectionMatrix();
    }
    // Secousse : amplitude au carré du « trauma » pour des petits chocs discrets
    if (this.trauma > 0) {
      const a = this.trauma * this.trauma * 0.12;
      this.camera.position.x += (Math.random() - 0.5) * a;
      this.camera.position.y += (Math.random() - 0.5) * a;
      this.camera.rotation.z += (Math.random() - 0.5) * a * 0.3;
      this.trauma = Math.max(0, this.trauma - dt * 2.2);
    }
  }
  // Direction avant projetée au sol (pour un déplacement relatif à la caméra)
  forward(out = new THREE.Vector3()) {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }
  // Zoom-punch : l'angle de vue se resserre puis revient
  kick(deg) { if (!this.reduced) this.fovKick = Math.max(this.fovKick || 0, deg); }

  shake(amount) { if (!this.reduced) this.trauma = Math.min(1, this.trauma + amount); }

  // Point visé par le centre de l'écran (raycast terrain), pour les tirs
  aimPoint(maxDist = 60) {
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    const origin = this.camera.position.clone().addScaledVector(dir, this.currentDist);
    const d = this.aimRaycast ? this.aimRaycast(origin, dir, maxDist) : maxDist;
    return origin.addScaledVector(dir, d);
  }

  snap(targetPos) {
    this.focus.set(targetPos.x, targetPos.y + this.offsetY, targetPos.z);
  }
}
