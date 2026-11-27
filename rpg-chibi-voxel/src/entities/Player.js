import * as THREE from 'three';
import { ChibiRig } from './ChibiRig.js';
import { toon } from '../core/ToonMaterials.js';
import { moveBody } from '../world/VoxelPhysics.js';
import { B } from '../world/blocks.js';
import { Vitals } from '../systems/Vitals.js';
import { makeSword, SwingTrail } from './Weapons.js';

// Réglages de déplacement
const WALK = 4.2, RUN = 7.2, SWIM = 2.6, SWIM_FAST = 4.0, GLIDE = 6.5;
const GRAVITY = 24, JUMP_V = 8.2, GLIDE_FALL = 2.0;
const COYOTE = 0.12, BUFFER = 0.13;

/*
  Coups de mêlée (combo de 3). active = fenêtre de la hitbox (s), reach = distance du centre
  de la sphère devant le joueur, chain = à partir de quand on peut enchaîner.
*/
const MOVES = [
  { anim: 'slash1', duration: 0.34, active: [0.1, 0.22], damage: 14, radius: 0.85, reach: 0.85, lunge: 2.5, cost: 10, chain: 0.18 },
  { anim: 'slash2', duration: 0.34, active: [0.1, 0.22], damage: 14, radius: 0.85, reach: 0.85, lunge: 2.5, cost: 10, chain: 0.18 },
  { anim: 'slam', duration: 0.5, active: [0.24, 0.34], damage: 28, radius: 1.25, reach: 1.0, lunge: 4.5, cost: 16, chain: 0.5 },
];
const ROLL = { duration: 0.42, speed: 9, iframes: 0.32, cost: 22 };
const THROW = { cost: 9, cooldown: 0.38, release: 0.11, damage: 11 };

/*
  Joueur : contrôleur + physique + rig. Modes :
  ground (au sol) · air (saut/chute) · glide (planeur, Espace en l'air) · swim (eau profonde)
*/
export class Player {
  constructor(game) {
    const scene = game.scene;
    this.game = game;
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
    // Combat
    this.team = 'player';
    this.radius = 0.3;
    this.vitals = new Vitals({ hp: 100, stamina: 100 });
    this.invuln = 0;
    this.attack = null; // { move, i, t, hits:Set }
    this.comboBuffer = 0;
    this.roll = null;
    this.throwCd = 0;
    this.throwT = -1;
    this.deadT = 0;
    this.sword = makeSword();
    this.rig.handR.add(this.sword);
    this.trail = new SwingTrail(scene, '#fff6d8');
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

  get alive() { return this.vitals.alive; }

  // Coup reçu : recul, invulnérabilité courte, grimace
  onHit({ dir, damage }) {
    this.invuln = 0.6;
    this.velocity.x = dir.x * 7; this.velocity.z = dir.z * 7;
    this.velocity.y = Math.max(this.velocity.y, 4);
    this.onGround = false;
    this.attack = null;
    if (this.mode === 'glide') this.mode = 'air';
    this.rig.play('hurt');
    this.game?.hud.hurtFlash(damage);
    if (!this.alive) this._die();
  }
  _die() {
    this.mode = 'dead';
    this.deadT = 2.5;
    this.rig.setExpression('hurt');
    this.attack = this.roll = null;
  }
  respawn(pos) {
    this.position.copy(pos);
    this.velocity.set(0, 0, 0);
    this.vitals.reset();
    this.mode = 'air';
    this.rig.setExpression('happy', 1.2);
    this.root.rotation.x = 0;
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
    this.vitals.update(dt);
    if (this.invuln > 0) this.invuln -= dt;
    if (this.throwCd > 0) this.throwCd -= dt;

    // K.O. : allongé, puis réapparition au point de départ
    if (this.mode === 'dead') {
      this.deadT -= dt;
      v.x *= Math.exp(-dt * 6); v.z *= Math.exp(-dt * 6);
      v.y = Math.max(v.y - GRAVITY * dt, -32);
      moveBody(world, this, dt);
      this.root.rotation.x += (-1.45 - this.root.rotation.x) * (1 - Math.exp(-dt * 10));
      this.rig.update(dt, { speed: 0, run: 0, grounded: true, vy: 0, mode: 'ground' });
      if (this.deadT <= 0) this.respawn(this.spawnPoint);
      return;
    }
    const axis = input.moveAxis();
    const fwd = cam.forward();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const wish = new THREE.Vector3().addScaledVector(fwd, axis.y).addScaledVector(right, axis.x);
    const moving = wish.lengthSq() > 0;
    if (moving) wish.normalize();
    let sprint = input.down('ShiftLeft', 'ShiftRight') && moving;
    if (sprint && (this.mode === 'ground' || this.mode === 'swim')) sprint = this.vitals.drain(12, dt);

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

    if (this.mode === 'glide' && !this.vitals.drain(5, dt)) this.mode = 'air';

    // Combat : roulade, combo de mêlée, lancer
    this._combat(dt, input, cam, wish, moving);

    // Vitesse horizontale cible selon le mode
    let speed = sprint ? RUN : WALK, accel = 14;
    if (this.mode === 'air') accel = 5;
    if (this.mode === 'swim') { speed = sprint ? SWIM_FAST : SWIM; accel = 5; }
    if (this.mode === 'glide') {
      speed = GLIDE; accel = 2.5;
      // Sans entrée, le planeur continue tout droit
      if (!moving) wish.set(Math.sin(this.facing), 0, Math.cos(this.facing)).multiplyScalar(0.7);
    }
    if (this.attack) speed *= 0.25; // on se déplace peu en frappant
    const k = 1 - Math.exp(-dt * accel);
    if (this.roll) {
      // Roulade : vitesse imposée dans la direction choisie
      v.x = this.roll.dir.x * ROLL.speed; v.z = this.roll.dir.z * ROLL.speed;
    } else {
      v.x += (wish.x * speed - v.x) * k;
      v.z += (wish.z * speed - v.z) * k;
    }

    // Vertical
    if (this.mode === 'swim') {
      // Flottaison : la tête reste hors de l'eau ; Espace remonte, C / Ctrl plonge
      let target = THREE.MathUtils.clamp((this.waterDepth - 0.85) * 4, -1.5, 2.5);
      if (input.down('Space')) target = 2.6;
      if (input.down('KeyC')) target = -2.6;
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
      if (impact > 17) {
        // Dégâts de chute
        this.game.combat.hit(this, { damage: (impact - 17) * 3.5, kind: 'fall' });
        this.game.particles.burst(this.position, { n: 10, color: '#f3ead8', speed: 3, up: 1.5, size: 0.14 });
      } else if (impact > 6) this.game.particles.burst(this.position, { n: 4, color: '#f3ead8', speed: 1.5, up: 1, size: 0.1, life: 0.35 });
      if (this.mode === 'glide') this.mode = 'ground';
    }
    if (this.onGround && this.mode !== 'swim') this.mode = 'ground';

    // Orientation : vers la direction de déplacement
    const hs = Math.hypot(v.x, v.z);
    if (hs > 0.3 && (moving || this.mode === 'glide') && !this.attack && !this.roll) {
      const target = Math.atan2(v.x, v.z);
      let d = target - this.facing;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.facing += d * Math.min(1, dt * (this.mode === 'ground' ? 14 : 6));
    }
    this.root.rotation.y = this.facing;
    // Inclinaison dans les virages en planeur
    this.root.rotation.z = this.mode === 'glide' ? THREE.MathUtils.clamp(-axis.x * 0.25, -0.3, 0.3) : 0;


    // Expression d'ambiance
    if (this.mode !== wasMode && this.rig.exprT <= 0) {
      if (this.mode === 'glide') this.rig.setExpression('happy');
      else if (wasMode === 'glide' || this.mode === 'ground') this.rig.setExpression('neutral');
      if (this.mode === 'swim') this.rig.setExpression('surprised', 0.6);
    }

    this._updateGlider(dt);
    this.trail.update(this.sword.userData.base, this.sword.userData.tip, !!this.attack && this.attack.t >= this.attack.move.active[0] - 0.04 && this.attack.t <= this.attack.move.active[1] + 0.03);
    // Clignotement pendant l'invulnérabilité après un coup
    this.rig.squash.visible = !(this.invuln > 0 && !this.roll && Math.floor(this.invuln * 20) % 2 === 0);
    this.rig.squash.position.y = this.visualY;
    this.rig.update(dt, {
      speed: hs, run: THREE.MathUtils.clamp((hs - WALK) / (RUN - WALK), 0, 1),
      grounded: this.mode === 'ground', vy: v.y, mode: this.mode,
    });
  }

  _combat(dt, input, cam, wish, moving) {
    const grounded = this.mode === 'ground';
    const face = (x, z) => { this.facing = Math.atan2(x, z); };

    // Roulade (C au sol) : invulnérable au début, annule une attaque
    if (this.roll) {
      this.roll.t += dt;
      if (this.roll.t < ROLL.iframes) this.invuln = Math.max(this.invuln, 0.02);
      if (this.roll.t >= ROLL.duration) this.roll = null;
    } else if (grounded && input.justPressed('KeyC') && this.vitals.spend(ROLL.cost)) {
      const dir = moving ? wish.clone() : new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing));
      this.roll = { t: 0, dir };
      this.attack = null;
      face(dir.x, dir.z);
      this.rig.play('roll');
      this.game.particles.burst(this.position, { n: 6, color: '#f3ead8', speed: 2, up: 1, size: 0.12, life: 0.4 });
      return;
    }
    if (this.roll) return;

    // Combo de mêlée (clic gauche) avec tampon d'appui
    if (input.mouse.clicked.has(0)) this.comboBuffer = 0.3;
    else this.comboBuffer -= dt;
    const canAct = this.mode === 'ground' || this.mode === 'air';
    if (this.attack) {
      const a = this.attack;
      a.t += dt;
      const m = a.move;
      // Fenêtre active : la hitbox (sphère devant le héros) touche chaque cible une fois
      if (a.t >= m.active[0] && a.t <= m.active[1]) {
        const c = this.position.clone();
        c.x += Math.sin(this.facing) * m.reach;
        c.z += Math.cos(this.facing) * m.reach;
        c.y += 0.7;
        for (const t of this.game.combat.querySphere(c, m.radius, this.team)) {
          if (a.hits.has(t)) continue;
          a.hits.add(t);
          this.game.combat.hit(t, {
            damage: m.damage, from: this.position, source: this, kind: 'melee',
            dir: new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing)),
          });
        }
        if (a.i === 2 && !a.shook && grounded) { a.shook = true; this.game.cam.shake(0.15); this.game.particles.burst(c.setY(this.position.y + 0.1), { n: 10, color: '#f3ead8', speed: 4, up: 1.5, size: 0.12 }); }
      }
      const next = a.i + 1;
      if (this.comboBuffer > 0 && next < MOVES.length && a.t >= m.chain) this._startMove(next, cam);
      else if (a.t >= m.duration) this.attack = null;
    } else if (this.comboBuffer > 0 && canAct) {
      this._startMove(0, cam);
    }

    // Lancer (clic droit) : orbe vers le point visé par le réticule
    if (input.mouse.clicked.has(2) && canAct && !this.attack && this.throwCd <= 0 && this.vitals.spend(THROW.cost)) {
      this.throwCd = THROW.cooldown;
      this.throwT = 0;
      const f = cam.forward();
      face(f.x, f.z);
      this.rig.play('throw');
    }
    if (this.throwT >= 0) {
      this.throwT += dt;
      if (this.throwT >= THROW.release) {
        this.throwT = -1;
        const from = this.rig.handR.getWorldPosition(new THREE.Vector3());
        from.y += 0.15;
        const target = cam.aimPoint(60);
        this.game.projectiles.spawn({ from, dir: target.sub(from), speed: 24, gravity: 2, damage: THROW.damage, team: 'player', color: '#ffe27a', owner: this });
      }
    }
  }

  _startMove(i, cam) {
    const m = MOVES[i];
    if (!this.vitals.spend(m.cost)) { this.comboBuffer = 0; return; }
    this.attack = { move: m, i, t: 0, hits: new Set() };
    this.comboBuffer = 0;
    // On frappe dans la direction de la caméra (visée naturelle)
    const f = cam.forward();
    this.facing = Math.atan2(f.x, f.z);
    if (this.mode === 'ground') {
      this.velocity.x = f.x * m.lunge;
      this.velocity.z = f.z * m.lunge;
    }
    this.rig.play(m.anim);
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
