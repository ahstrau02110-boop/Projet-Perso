import * as THREE from 'three';
import { Vitals } from '../systems/Vitals.js';
import { patchToon, toonGradient } from '../core/ToonMaterials.js';

/*
  « Pouf d'entraînement » : poteau + tête de paille ronde + bras en croix.
  Variante « lanceur » : petit canon sur la tête, tire des boules lentes vers le joueur
  (pour tester vie, invulnérabilité et esquive avant l'arrivée des vrais mobs).
*/
const INK = new THREE.MeshBasicMaterial({ color: '#3b3350' });

export class TrainingDummy {
  constructor(game, pos, { launcher = false } = {}) {
    this.game = game;
    this.team = 'enemy';
    this.launcher = launcher;
    this.radius = 0.4;
    this.height = 1.6;
    this.invuln = 0;
    this.vitals = new Vitals({ hp: launcher ? 60 : 120 });
    this.root = new THREE.Group();
    this.position = this.root.position.copy(pos);
    this.wobble = new THREE.Group(); // pivot au pied : oscille quand on le frappe
    this.root.add(this.wobble);
    this.wob = new THREE.Vector2(); this.wobV = new THREE.Vector2();
    this.flash = 0;
    this.respawn = 0;
    this.cooldown = 2 + Math.random();

    // Matériaux propres (flash blanc par émissif sans toucher aux matériaux partagés)
    const mk = (c) => patchToon(new THREE.MeshToonMaterial({ color: c, gradientMap: toonGradient() }));
    this.mats = [mk('#c9a27e'), mk(launcher ? '#ffc4d6' : '#f6dfae'), mk('#e9c48f')];
    const [wood, sack, straw] = this.mats;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.0, 8), wood);
    post.position.y = 0.5;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.9, 8), wood);
    bar.rotation.z = Math.PI / 2;
    bar.position.y = 0.85;
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.2, 4, 10), straw);
    body.position.y = 0.75;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 14), sack);
    head.position.y = 1.28;
    this.head = head;
    // Yeux en croix cousus + bouche en zigzag
    for (const s of [-1, 1]) {
      for (const a of [0.8, -0.8]) {
        const l = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 4), INK);
        l.rotation.set(Math.PI / 2, 0, a);
        l.rotation.order = 'YXZ';
        l.position.set(s * 0.12, 0.04, 0.31);
        head.add(l);
      }
    }
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.011, 4, 8, Math.PI), INK);
    mouth.position.set(0, -0.1, 0.32);
    head.add(mouth);
    for (const m of [post, bar, body, head]) { m.castShadow = true; this.wobble.add(m); }
    if (launcher) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.3, 10), mk('#9fd8ff'));
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.34, 0.08);
      head.add(barrel);
    }
    game.scene.add(this.root);
    game.combat.add(this);
  }
  get alive() { return this.vitals.alive; }

  onHit({ dir, crit }) {
    this.flash = 1;
    // Impulsion d'oscillation dans le sens du coup
    this.wobV.x += dir.z * (crit ? 9 : 6);
    this.wobV.y += -dir.x * (crit ? 9 : 6);
    if (!this.vitals.alive) {
      this.respawn = 4;
      this.game.particles.burst(this.head.getWorldPosition(new THREE.Vector3()), { n: 24, color: '#f6dfae', speed: 4, up: 4, size: 0.14, life: 0.8 });
    }
  }

  update(dt) {
    const g = this.game;
    // Ressort d'oscillation (x/z)
    this.wobV.addScaledVector(this.wob, -120 * dt);
    this.wobV.multiplyScalar(Math.exp(-dt * 5));
    this.wob.addScaledVector(this.wobV, dt);
    this.wobble.rotation.x = this.wob.x * 0.12;
    this.wobble.rotation.z = this.wob.y * 0.12;

    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 6);
    for (const m of this.mats) m.emissive.setScalar(this.flash * 0.8);

    // K.O. : couché puis se relève avec la vie pleine
    if (!this.alive) {
      this.respawn -= dt;
      this.root.rotation.x += (-1.4 - this.root.rotation.x) * (1 - Math.exp(-dt * 8));
      if (this.respawn <= 0) { this.vitals.reset(); this.root.rotation.x = 0; this.wobV.set(6, 0); }
      return;
    }
    // Se régénère quand on le laisse tranquille
    if (this.vitals.combatTimer > 4) this.vitals.heal(40 * dt);
    this.vitals.combatTimer += dt;

    // Le pouf regarde le joueur
    const p = g.player.position;
    const dx = p.x - this.position.x, dz = p.z - this.position.z;
    const yaw = Math.atan2(dx, dz);
    let d = yaw - this.root.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.root.rotation.y += d * Math.min(1, dt * 3);

    if (this.launcher && g.player.alive) {
      this.cooldown -= dt;
      const dist = Math.hypot(dx, dz);
      if (this.cooldown <= 0 && dist < 11) {
        this.cooldown = 2.6;
        const from = this.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.3, 0));
        const to = p.clone().add(new THREE.Vector3(0, 0.8, 0));
        g.projectiles.spawn({ from, dir: to.sub(from), speed: 9, gravity: 0, damage: 12, team: 'enemy', color: '#ff9fbf', radius: 0.2, life: 3, owner: this });
        this.wobV.x -= 4;
      }
    }
  }
}
