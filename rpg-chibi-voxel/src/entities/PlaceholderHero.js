import * as THREE from 'three';
import { toon } from '../core/ToonMaterials.js';
import { moveBody } from '../world/VoxelPhysics.js';

// Héros provisoire (phase 1) : silhouette chibi simple. Le vrai rig arrive en phase 3.
export class PlaceholderHero {
  constructor(scene) {
    this.root = new THREE.Group();
    this.position = this.root.position;
    this.velocity = new THREE.Vector3();
    this.onGround = true;
    this.halfWidth = 0.3;
    this.height = 1.35;
    this.stepHeight = 1;
    this.visualY = 0; // décalage visuel lissé après une marche
    this.facing = 0;

    const skin = toon('#fff1e2');
    const cloth = toon('#8fd3c7');
    const ink = new THREE.MeshBasicMaterial({ color: '#2a2238' });

    // Grosse tête ≈ 50 % de la hauteur totale (~1,4 m)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 16), skin);
    head.position.y = 1.02;
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.18, 4, 12), cloth);
    body.position.y = 0.52;
    const eyeG = new THREE.SphereGeometry(0.035, 8, 6);
    const eyeL = new THREE.Mesh(eyeG, ink); eyeL.position.set(-0.12, 1.04, 0.33);
    const eyeR = new THREE.Mesh(eyeG, ink); eyeR.position.set(0.12, 1.04, 0.33);
    const legG = new THREE.CylinderGeometry(0.025, 0.025, 0.34, 6);
    const legL = new THREE.Mesh(legG, ink); legL.position.set(-0.07, 0.18, 0);
    const legR = new THREE.Mesh(legG, ink); legR.position.set(0.07, 0.18, 0);
    this.body = new THREE.Group();
    this.body.add(head, body, eyeL, eyeR, legL, legR);
    this.body.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
    this.root.add(this.body);
    scene.add(this.root);
  }

  update(dt, input, cam, world) {
    const axis = input.moveAxis();
    const fwd = cam.forward();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const wish = new THREE.Vector3().addScaledVector(fwd, axis.y).addScaledVector(right, axis.x);
    const speed = input.down('ShiftLeft', 'ShiftRight') ? 7.5 : 4.2;
    if (wish.lengthSq() > 0) {
      wish.normalize();
      // Rotation douce vers la direction de déplacement
      const target = Math.atan2(wish.x, wish.z);
      let d = target - this.facing;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.facing += d * Math.min(1, dt * 14);
    }
    // Accélération / freinage
    const k = 1 - Math.exp(-dt * (this.onGround ? 14 : 4));
    this.velocity.x += (wish.x * speed - this.velocity.x) * k;
    this.velocity.z += (wish.z * speed - this.velocity.z) * k;

    if (this.onGround && input.justPressed('Space')) { this.velocity.y = 7.5; this.onGround = false; }
    this.velocity.y = Math.max(this.velocity.y - 22 * dt, -30);
    moveBody(world, this, dt);
    // Lissage visuel de la montée de marche (la physique, elle, est instantanée)
    this.visualY = (this.visualY - this.stepped) * Math.exp(-dt * 18);

    this.root.rotation.y = this.facing;
    // Petit rebond de marche, en attendant le vrai rig
    const v = Math.hypot(this.velocity.x, this.velocity.z);
    this.body.position.y = this.visualY + (this.onGround ? Math.abs(Math.sin(performance.now() / 1000 * v * 2.2)) * 0.06 * Math.min(1, v) : 0);
  }
}
