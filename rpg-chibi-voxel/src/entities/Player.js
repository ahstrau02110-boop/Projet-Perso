import * as THREE from 'three';
import { ChibiRig } from './ChibiRig.js';
import { toon } from '../core/ToonMaterials.js';
import { moveBody } from '../world/VoxelPhysics.js';
import { B } from '../world/blocks.js';

// Réglages de déplacement
const WALK = 4.2, RUN = 7.2, SWIM = 2.6, SWIM_FAST = 4.0, GLIDE = 6.5;
const GRAVITY = 24, JUMP_V = 8.2, GLIDE_FALL = 2.0;
const COYOTE = 0.12, BUFFER = 0.13;

/*
  Joueur : contrôleur + physique + rig. Modes :
  ground (au sol) · air (saut/chute) · glide (planeur, Espace en l'air) · swim (eau profonde)
*/
export class Player {
  constructor(scene) {
    this.rig = new ChibiRig({ outfit: '#8fd3c7', shoes: '#6aa9c9', scarf: '#ffb86b', sprout: '#9ee6a8' });
    this.root = this.rig.root;
    this.position = this.root.position;
    this.velocity = new THREE.Vector3();
    this.halfWidth = 0.28;
    this.height = 1.35;
    this.stepHeight = 1;
    this.onGround = false;
    this.mode = 'air';
    this.facing = 0;
    this.visualY = 0;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.waterDepth = 0;
    this.glider = this._buildGlider();
    this.rig.root.add(this.glider);
    scene.add(this.root);
  }

  // Planeur : voile arrondie pastel + 2 suspentes vers les mains
  _buildGlider() {
    const g = new THREE.Group();
    const canopy = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, 0.7, 20, 1, true, -1.1, 2.2),
      toon('#ffd27a', { side: THREE.DoubleSide }),
    );
    // Arc gauche-droite au-dessus de la tête, axe du cylindre vers l'avant
    canopy.rotation.x = -Math.PI / 2;
    canopy.position.y = 1.2;
    canopy.castShadow = true;
    g.add(canopy);
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.96, 0.96, 0.18, 20, 1, true, -1.1, 2.2),
      toon('#ff9fbf', { side: THREE.DoubleSide }),
    );
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.y = 1.2;
    g.add(stripe);
    const ink = new THREE.MeshBasicMaterial({ color: '#3b3350' });
    for (const s of [-1, 1]) {
      // Suspente : des mains (≈ y 1,0) au bord de la voile (x ±0,85, y ≈ 2,2)
      const line = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.35, 4), ink);
      line.position.set(s * 0.525, 1.04, 0);
      line.rotation.z = -s * 0.5;
      g.add(line);
    }
    g.position.y = 0.55;
    g.scale.setScalar(0.001);
    g.visible = false;
    return g;
  }

  // Profondeur d'eau au niveau des pieds (0 si hors de l'eau)
  _waterDepth(world) {
    const x = Math.floor(this.position.x), z = Math.floor(this.position.z);
    let y = Math.floor(this.position.y + 0.05);
    if (world.getBlock(x, y, z) !== B.WATER) return 0;
    while (world.getBlock(x, y + 1, z) === B.WATER) y++;
    return y + 1 - 0.14 - this.position.y; // surface de l'eau légèrement sous le bloc
  }

  update(dt, input, cam, world) {
    const v = this.velocity;
    const axis = input.moveAxis();
    const fwd = cam.forward();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const wish = new THREE.Vector3().addScaledVector(fwd, axis.y).addScaledVector(right, axis.x);
    const moving = wish.lengthSq() > 0;
    if (moving) wish.normalize();
    const sprint = input.down('ShiftLeft', 'ShiftRight');

    this.waterDepth = this._waterDepth(world);
    const wasMode = this.mode;
    if (this.waterDepth > 0.75) this.mode = 'swim';
    else if (this.mode === 'swim' && this.waterDepth > 0.45) this.mode = 'swim';
    else if (this.onGround) this.mode = 'ground';
    else if (this.mode !== 'glide') this.mode = 'air';

    // Saut : coyote time + tampon d'appui pour un contrôle tolérant
    this.coyote = this.onGround ? COYOTE : this.coyote - dt;
    this.jumpBuffer = input.justPressed('Space') ? BUFFER : this.jumpBuffer - dt;
    let jumped = false;
    if (this.jumpBuffer > 0 && this.coyote > 0 && this.mode !== 'swim') {
      v.y = JUMP_V;
      this.coyote = this.jumpBuffer = 0;
      this.mode = 'air';
      jumped = true;
      this.rig.bounce(7); // étirement au décollage
    }

    // Planeur : Espace en l'air (en descente) pour ouvrir, Espace de nouveau pour fermer
    if (!jumped && input.justPressed('Space')) {
      if (this.mode === 'air' && v.y < 2) { this.mode = 'glide'; this.jumpBuffer = 0; }
      else if (this.mode === 'glide') this.mode = 'air';
    }

    // Vitesse horizontale cible selon le mode
    let speed = sprint ? RUN : WALK, accel = 14;
    if (this.mode === 'air') accel = 5;
    if (this.mode === 'swim') { speed = sprint ? SWIM_FAST : SWIM; accel = 5; }
    if (this.mode === 'glide') {
      speed = GLIDE; accel = 2.5;
      // Sans entrée, le planeur continue tout droit
      if (!moving) wish.set(Math.sin(this.facing), 0, Math.cos(this.facing)).multiplyScalar(0.7);
    }
    const k = 1 - Math.exp(-dt * accel);
    v.x += (wish.x * speed - v.x) * k;
    v.z += (wish.z * speed - v.z) * k;

    // Vertical
    if (this.mode === 'swim') {
      // Flottaison : la tête reste hors de l'eau ; Espace remonte, C / Ctrl plonge
      let target = THREE.MathUtils.clamp((this.waterDepth - 0.85) * 4, -1.5, 2.5);
      if (input.down('Space')) target = 2.6;
      if (input.down('KeyC', 'ControlLeft')) target = -2.6;
      v.y += (target - v.y) * (1 - Math.exp(-dt * 5));
      // Sortie de l'eau : saut quand on touche un bord en surface
      if (input.justPressed('Space') && this.hitWall && this.waterDepth < 1.3) { v.y = JUMP_V * 0.9; this.mode = 'air'; }
    } else if (this.mode === 'glide') {
      v.y = Math.max(v.y - GRAVITY * dt, -GLIDE_FALL);
      if (v.y < -GLIDE_FALL + 0.01) v.y += (-GLIDE_FALL - v.y) * (1 - Math.exp(-dt * 4));
    } else {
      v.y = Math.max(v.y - GRAVITY * dt, -32);
    }

    // Physique
    const vyBefore = v.y;
    this.canStepAir = this.mode === 'swim'; // grimper une berge d'1 bloc depuis l'eau
    const wasGround = this.onGround;
    moveBody(world, this, dt);
    this.visualY = (this.visualY - this.stepped) * Math.exp(-dt * 18);

    // Réception : squash proportionnel à la vitesse d'impact ; grosse chute = grimace
    if (this.onGround && !wasGround && wasMode !== 'swim') {
      const impact = -vyBefore;
      this.rig.bounce(-Math.min(9, impact * 0.55));
      if (impact > 17) this.rig.play('hurt');
      if (this.mode === 'glide') this.mode = 'ground';
    }
    if (this.onGround && this.mode !== 'swim') this.mode = 'ground';

    // Orientation : vers la direction de déplacement
    const hs = Math.hypot(v.x, v.z);
    if (hs > 0.3 && (moving || this.mode === 'glide')) {
      const target = Math.atan2(v.x, v.z);
      let d = target - this.facing;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.facing += d * Math.min(1, dt * (this.mode === 'ground' ? 14 : 6));
    }
    this.root.rotation.y = this.facing;
    // Inclinaison dans les virages en planeur
    this.root.rotation.z = this.mode === 'glide' ? THREE.MathUtils.clamp(-axis.x * 0.25, -0.3, 0.3) : 0;

    // Attaque de test (le vrai combat arrive en phase 4)
    if (input.mouse.clicked.has(0) && !this.rig.action) this.rig.play('attack');

    // Expression d'ambiance
    if (this.mode !== wasMode && this.rig.exprT <= 0) {
      if (this.mode === 'glide') this.rig.setExpression('happy');
      else if (wasMode === 'glide' || this.mode === 'ground') this.rig.setExpression('neutral');
      if (this.mode === 'swim') this.rig.setExpression('surprised', 0.6);
    }

    this._updateGlider(dt);
    this.rig.squash.position.y = this.visualY;
    this.rig.update(dt, {
      speed: hs, run: THREE.MathUtils.clamp((hs - WALK) / (RUN - WALK), 0, 1),
      grounded: this.mode === 'ground', vy: v.y, mode: this.mode,
    });
  }

  _updateGlider(dt) {
    const g = this.glider;
    const open = this.mode === 'glide';
    const target = open ? 1 : 0.001;
    const s = g.scale.x + (target - g.scale.x) * (1 - Math.exp(-dt * (open ? 14 : 20)));
    g.scale.setScalar(s);
    g.visible = s > 0.01;
    // Léger roulis de la voile
    g.rotation.z = Math.sin(this.rig.time * 2.1) * 0.05;
  }
}
