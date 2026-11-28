import * as THREE from 'three';
import { ThirdPersonCamera } from '../core/ThirdPersonCamera.js';

/*
  Caméra de duel verrouillée : placée derrière le joueur, dans l'axe joueur → adversaire,
  elle cadre toujours les deux combattants. La distance suit leur écart ; la souris
  décale légèrement l'angle (retour progressif au centre).
  Sans cible (menu, transitions), elle se comporte comme la caméra 3e personne classique.
*/
export class DuelCamera extends ThirdPersonCamera {
  constructor(camera, input) {
    super(camera, input);
    this.target = null;
    this.orbit = 0; // décalage d'angle autour du joueur (rad)
    this.lift = 0.32; // hauteur de vue (rad)
    this._t = new THREE.Vector3();
    this._p = new THREE.Vector3();
  }
  update(dt, targetPos) {
    const tgt = this.target?.alive !== false && this.target?.position ? this.target : null;
    if (!tgt) return super.update(dt, targetPos);
    const m = this.input.mouse;
    this.orbit = THREE.MathUtils.clamp(this.orbit - m.dx * this.sensitivity, -1.1, 1.1);
    this.lift = THREE.MathUtils.clamp(this.lift + m.dy * this.sensitivity * 0.6, 0.12, 0.7);
    // Recentrage progressif quand la souris ne bouge pas
    if (Math.abs(m.dx) < 0.5) this.orbit *= Math.exp(-dt * 0.8);

    const p = this._p.set(targetPos.x, targetPos.y + 1.4, targetPos.z);
    const t = this._t.set(tgt.position.x, tgt.position.y + (tgt.height || 1.7) * 0.6, tgt.position.z);
    const dx = t.x - p.x, dz = t.z - p.z;
    const sep = Math.hypot(dx, dz) || 1;
    // Angle de la caméra : derrière le joueur par rapport à l'adversaire, + décalage souris
    const yaw = Math.atan2(-dx, -dz) + this.orbit;
    this.yaw = yaw; // exposé pour forward() : déplacements relatifs à la caméra
    const dist = THREE.MathUtils.clamp(3.6 + sep * 0.45, 4.2, 9.5);
    this.distance = THREE.MathUtils.damp(this.distance, dist, 4, dt);
    // Point visé : entre les deux combattants, plus près du joueur
    const look = p.clone().lerp(t, 0.42);
    const goal = look.clone();
    goal.x += Math.sin(yaw) * Math.cos(this.lift) * this.distance;
    goal.z += Math.cos(yaw) * Math.cos(this.lift) * this.distance;
    goal.y = p.y + Math.sin(this.lift) * this.distance * 0.8;
    // Léger décalage latéral pour ne pas masquer l'adversaire derrière le joueur
    const side = 0.9;
    goal.x += Math.cos(yaw) * side; goal.z -= Math.sin(yaw) * side;
    this.focus.x = THREE.MathUtils.damp(this.focus.x, look.x, 8, dt);
    this.focus.y = THREE.MathUtils.damp(this.focus.y, look.y, 6, dt);
    this.focus.z = THREE.MathUtils.damp(this.focus.z, look.z, 8, dt);
    const cam = this.camera.position;
    if (!this._init) { cam.copy(goal); this._init = true; }
    cam.x = THREE.MathUtils.damp(cam.x, goal.x, 7, dt);
    cam.y = THREE.MathUtils.damp(cam.y, Math.max(0.5, goal.y), 7, dt);
    cam.z = THREE.MathUtils.damp(cam.z, goal.z, 7, dt);
    this.currentDist = cam.distanceTo(p);
    this.camera.lookAt(this.focus);
    this._fx(dt);
  }
  // Effets communs (secousse, zoom-punch) partagés avec la caméra classique
  _fx(dt) {
    if (this.fovKick > 0.01) {
      this.fovKick *= Math.exp(-dt * 5);
      this.camera.fov = 60 - this.fovKick;
      this.camera.updateProjectionMatrix();
    }
    if (this.trauma > 0) {
      const a = this.trauma * this.trauma * 0.12;
      this.camera.position.x += (Math.random() - 0.5) * a;
      this.camera.position.y += (Math.random() - 0.5) * a;
      this.camera.rotation.z += (Math.random() - 0.5) * a * 0.3;
      this.trauma = Math.max(0, this.trauma - dt * 2.2);
    }
  }
  // Visée des tirs : le centre de l'adversaire
  aimPoint(maxDist = 60) {
    if (this.target?.alive) return this._t.clone();
    return super.aimPoint(maxDist);
  }
}
