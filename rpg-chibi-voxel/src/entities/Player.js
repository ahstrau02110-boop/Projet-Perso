import * as THREE from 'three';
import { createCharacter } from './character/createCharacter.js';
import { localMove } from './character/AnimationController.js';
import { toon } from '../core/ToonMaterials.js';
import { moveBody } from '../world/VoxelPhysics.js';
import { B } from '../world/blocks.js';
import { Vitals } from '../systems/Vitals.js';
import { Posture } from '../duel/Posture.js';
import { SwingTrail, buildWeaponModel } from './Weapons.js';
import { SPELLS, KI, MAX_SPELL_SLOTS } from '../data/spells.js';
import { RELICS, MAX_RELIC_LEVEL } from '../data/relics.js';
import { STYLES } from '../data/styles.js';
import { WEAPONS, KI_WAVE, GUARD } from '../data/weapons.js';

// Réglages de déplacement
const WALK = 4.2, RUN = 7.2, SWIM = 2.6, SWIM_FAST = 4.0, GLIDE = 6.5;
const GRAVITY = 24, JUMP_V = 8.2, GLIDE_FALL = 2.0;
const COYOTE = 0.12, BUFFER = 0.13;

const LUNGE_T = 0.12; // durée de l'élan d'attaque (s)
const ROLL = { cost: 22 }; // timings : src/data/animations.js (dodge*)


/*
  Joueur : contrôleur + physique + personnage (interface Character). Modes :
  ground (au sol) · air (saut/chute) · glide (planeur, Espace en l'air) · swim (eau profonde)
*/
export class Player {
  // charDef : personnage choisi (src/data/unlocks.js, CHARACTERS)
  constructor(game, charDef = null) {
    const scene = game.scene;
    this.game = game;
    this.charDef = charDef;
    // Héros : mannequin humanoïde glTF (Quaternius, CC0), recoloré
    this.char = createCharacter({ model: 'gltf', asset: charDef?.asset || 'mannequin', height: 1.78, colors: charDef?.colors || { M_Main: '#6f8fb8', M_Joints: '#2e2a3a' } });
    this.root = this.char.root;
    this.position = this.root.position;
    this.velocity = new THREE.Vector3();
    this.halfWidth = 0.3;
    this.height = 1.75;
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
    this.posture = new Posture(100);
    this.invuln = 0;
    this.attack = null; // { move, i, t, hits:Set }
    this.comboBuffer = 0;
    this.roll = null;
    this.throwCd = 0;
    this.throwH = null;
    this.weapon = WEAPONS.poings;
    this.grab = null; // saisie en cours
    this.charge = null; // charge de ki en cours
    this.bufferedSet = 'moves';
    // Modificateurs gagnés pendant la run (récompenses, reliques)
    this.stats = {
      meleeMult: 1, kiMult: 1, kiCostMult: 1, speedMult: 1, parryBonus: 0, regenMult: 1, finisherMult: 1, revives: 0,
      attackSpeed: 1, crit: 0, dodgeCostMult: 1, spellMult: 1, bounces: 0, cooldownMult: 1,
      // Styles de combat
      counterMult: 1, superArmor: 0, costMult: 1, kiGain: 1, spellCostMult: 1, kiTriple: 0, kiCdMult: 1,
    };
    // Inventaire de run : armes possédées, sorts (id, niveau, recharge), reliques
    this.weapons = ['poings'];
    this.spells = [];
    this.relics = [];
    // Fusion : niveaux des armes et reliques possédées en double ; synergies actives ; styles
    this.weaponLevels = { poings: 1 };
    this.relicLevels = {};
    this.syn = {};
    this.styles = ['ruisseau'];
    this.style = 'ruisseau';
    this.ki = 0; this.kiMax = KI.max;
    this.guarding = false; this.guardT = 0;
    this.counterT = 0; // fenêtre de riposte après un contre parfait
    this.stunT = 0;
    this.deadT = 0;
    this.weaponModel = {};
    // Aura de style : anneau discret au sol, couleur du style actif
    this.aura = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.62, 32), new THREE.MeshBasicMaterial({ color: '#9fd8ff', transparent: true, opacity: 0.55, depthWrite: false }));
    this.aura.rotation.x = -Math.PI / 2;
    this.aura.position.y = 0.04;
    this.root.add(this.aura);
    this.trail = new SwingTrail(scene, '#fff6d8');
    this._mountWeapon();
    this.glider = this._buildGlider();
    this.root.add(this.glider);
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
    g.position.y = 0.95; // voile au-dessus d'un humain de 1,8 m
    g.scale.setScalar(0.001);
    g.visible = false;
    return g;
  }

  get alive() { return this.vitals.alive; }

  // Équipement et bonus de départ du personnage
  applyLoadout(l) {
    if (!l) return;
    for (const w of l.weapons) if (!this.weapons.includes(w)) { this.weapons.push(w); this.weaponLevels[w] = 1; }
    this.weapon = WEAPONS[l.weapons[l.weapons.length - 1]];
    this._mountWeapon();
    for (const sp of l.spells) this.addSpell(sp);
    if (l.style && l.style !== this.style) { if (!this.styles.includes(l.style)) this.styles.push(l.style); this.setStyle(l.style); }
    for (const [k, v] of Object.entries(l.stats || {})) this.stats[k] += v;
    if (l.ki) this.ki = l.ki;
    if (l.hp) { this.vitals.maxHp += l.hp; this.vitals.hp = this.vitals.maxHp; }
  }

  /*
    Appelé par Combat avant d'appliquer des dégâts. Garde levée depuis moins de
    parryWindow = contre parfait (aucun dégât, ralenti, riposte possible) ;
    sinon blocage (dégâts réduits, coûte de l'endurance ; garde brisée si vide).
  */
  tryGuard(info) {
    if (!this.guarding || info.kind === 'fall') return null;
    if (info.from) {
      const tx = info.from.x - this.position.x, tz = info.from.z - this.position.z;
      const l = Math.hypot(tx, tz) || 1;
      if ((Math.sin(this.facing) * tx + Math.cos(this.facing) * tz) / l < -0.2) return null; // attaqué de dos
    }
    const g = this.game;
    if (this.guardT <= GUARD.parryWindow + this.stats.parryBonus) {
      this.counterT = GUARD.counterWindow;
      this.gainKi('parry');
      g.relics?.emit('parry', {});
      this.invuln = Math.max(this.invuln, 0.3);
      g.slowmo(0.25, 0.4);
      g.hud.callout('CONTRE !', '#9fe8ff');
      g.audio?.sfx.parry();
      g.hud.speedBurst(0.4);
      g.cam.kick(8);
      g.particles.burst(this.char.socket('hand_l').getWorldPosition(new THREE.Vector3()), { n: 16, color: '#9fe8ff', speed: 5, up: 3, size: 0.12, life: 0.5 });
      this.char.setExpression('attack', 0.8);
      return 'parry';
    }
    // Blocage : la posture encaisse (voir Combat), plus d'endurance
    if (this.posture.broken <= 0) {
      g.audio?.sfx.block();
      g.particles.burst(this.char.socket('hand_l').getWorldPosition(new THREE.Vector3()), { n: 6, color: '#cfe3ff', speed: 2.5, up: 1.5, size: 0.1 });
      return 'block';
    }
    // Garde brisée
    this.guarding = false;
    this.stunT = GUARD.breakStun;
    g.hud.callout('GARDE BRISÉE', '#ff8fb1');
    return null;
  }

  /*
    Coup reçu : réaction selon l'angle d'arrivée du coup (face, dos, gauche, droite),
    plus lourde si les dégâts sont importants ; recul et invulnérabilité courte.
  */
  onHit({ dir, damage, kind }) {
    // Style de l'Ours : l'attaque en cours n'est pas interrompue (super-armure)
    if (this.stats.superArmor > 0 && this.attack && kind !== 'fall' && this.alive) {
      this.invuln = 0.25;
      this.char.setFlash?.(0.6);
      this.game?.hud.hurtFlash(damage * 0.5);
      return;
    }
    this.invuln = 0.6;
    const heavy = damage >= 16;
    this.velocity.x = dir.x * (heavy ? 9 : 6); this.velocity.z = dir.z * (heavy ? 9 : 6);
    this.velocity.y = Math.max(this.velocity.y, heavy ? 5 : 3);
    this.onGround = false;
    this.attack = null;
    this.grab = null;
    this.charge = null;
    this.char.anim.stopUpper?.();
    if (this.mode === 'glide') this.mode = 'air';
    if (kind !== 'fall') this.char.anim.play(this._hitAnim(dir, heavy));
    this.game?.hud.hurtFlash(damage);
    if (!this.alive) this._die();
  }
  // Contré par l'adversaire : recul et courte ouverture
  stagger(d) {
    this.attack = null;
    this.stunT = Math.max(this.stunT, d * 0.5);
    this.char.anim.play('hitFront');
    this.game.cam.shake(0.2);
  }

  // Posture du joueur brisée : garde ouverte, étourdi un instant
  onPostureBreak() {
    this.posture.broken = 1.4;
    this.stunT = 1.4;
    this.guarding = false;
    this.attack = null;
    this.game.hud.callout('POSTURE BRISÉE', '#ff8fb1');
    this.game.audio?.sfx.hurt();
  }

  // Choix de la réaction : dir = sens de la poussée (de l'attaquant vers nous)
  _hitAnim(dir, heavy) {
    if (!this.char.isGltf) return 'hurt';
    if (heavy) return dir.lengthSq() > 0.01 && this._relAngle(dir) > 2.3 ? 'knockback' : 'hitHeavy';
    if (dir.lengthSq() < 0.01) return 'hitFront';
    const a = this._relAngle(dir); // 0 = poussé vers l'avant (frappé dans le dos)
    if (a < 0.8) return 'hitBack';
    if (a > 2.3) return 'hitFront';
    // Poussé vers notre gauche = frappé par la droite
    const side = Math.sin(this.facing) * dir.z - Math.cos(this.facing) * dir.x;
    return side > 0 ? 'hitRight' : 'hitLeft';
  }
  _relAngle(dir) {
    const d = Math.atan2(dir.x, dir.z) - this.facing;
    return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
  }

  _die() {
    // Plume de phénix : renaissance à 50 %
    if (this.stats.revives > 0) {
      this.stats.revives--;
      this.vitals.hp = this.vitals.maxHp * 0.5;
      this.invuln = 2;
      this.game.hud.callout('RENAISSANCE !', '#ffb86b');
      this.game.particles.burst(this.position, { n: 30, color: '#ffb86b', speed: 5, up: 5, size: 0.15, life: 0.9 });
      return;
    }
    this.mode = 'dead';
    this.deadT = 2.5;
    this.char.setExpression('hurt');
    this.attack = this.roll = null;
  }
  respawn(pos) {
    this.position.copy(pos);
    this.velocity.set(0, 0, 0);
    this.vitals.reset();
    this.mode = 'air';
    this.char.setExpression('happy', 1.2);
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
    this.vitals.regenMult = this.stats.regenMult;
    this.vitals.update(dt);
    this.posture.update(dt, this.vitals.hp / this.vitals.maxHp);
    if (this.posture.broken > 0) { this.posture.broken -= dt; if (this.posture.broken <= 0) this.posture.reset(); }
    for (const s of this.spells) if (s.cd > 0) s.cd = Math.max(0, s.cd - dt);
    this.game.relics?.tick(dt);
    if (this.invuln > 0) this.invuln -= dt;
    if (this.throwCd > 0) this.throwCd -= dt;
    if (this.counterT > 0) this.counterT -= dt;
    if (this.stunT > 0) this.stunT -= dt;

    // K.O. : allongé, puis réapparition au point de départ
    if (this.mode === 'dead') {
      this.deadT -= dt;
      v.x *= Math.exp(-dt * 6); v.z *= Math.exp(-dt * 6);
      v.y = Math.max(v.y - GRAVITY * dt, -32);
      moveBody(world, this, dt);
      // Modèle sans animation de mort : on bascule le corps
      if (!this.char.hasDeathAnim) this.root.rotation.x += (-1.45 - this.root.rotation.x) * (1 - Math.exp(-dt * 10));
      this.char.anim.setLocomotion({ speed: 0, run: 0, grounded: true, vy: 0, mode: 'dead' });
      this.char.anim.update(dt);
      if (this.deadT <= 0) {
        if (this.game.run) this.game.run.defeat();
        else this.respawn(this.spawnPoint);
        this.deadT = Infinity;
      }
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
    // Seuils de nage proportionnels à la taille du personnage
    const H = this.height;
    if (this.waterDepth > H * 0.6) this.mode = 'swim';
    else if (this.mode === 'swim' && this.waterDepth > H * 0.4) this.mode = 'swim';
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
      this.char.bounce(7); // étirement au décollage
      this.game.audio?.sfx.jump();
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
    if (this.mode !== 'glide') speed *= this.stats.speedMult;
    // Duel : sans sprint, on se déplace en garde face à l'adversaire (pas chassés, recul)
    const foe = this.game.cam.target;
    this.lockOn = !!(foe?.alive && this.mode === 'ground' && !sprint && !this.roll && !this.celebrate);
    if (this.lockOn && moving) speed = Math.min(speed, 3.0);
    if (this.attack) speed *= 0.25; // on se déplace peu en frappant
    if (this.guarding) speed *= 0.35;
    if (this.grab) speed = 0;
    if (this.charge?.anim) speed *= 0.5;
    if (this.celebrate) speed = 0;
    if (this.stunT > 0) speed = 0;
    const k = 1 - Math.exp(-dt * accel);
    const dashing = this.attack?.move.dash && this.attack.h.in('dash');
    const lunge = this.attack?.lunge;
    if (dashing) {
      // Ruée de riposte : vitesse imposée par _combat
    } else if (lunge && lunge.t > 0) {
      v.x = lunge.x; v.z = lunge.z;
      lunge.t -= dt;
    } else if (this.roll) {
      // Roulade : vitesse imposée dans la direction choisie
      v.x = this.roll.dir.x * this.roll.speed; v.z = this.roll.dir.z * this.roll.speed;
    } else {
      v.x += (wish.x * speed - v.x) * k;
      v.z += (wish.z * speed - v.z) * k;
    }

    // Vertical
    if (this.mode === 'swim') {
      // Flottaison : la tête reste hors de l'eau ; Espace remonte, C / Ctrl plonge
      let target = THREE.MathUtils.clamp((this.waterDepth - H * 0.62) * 4, -1.5, 2.5);
      if (input.down('Space')) target = 2.6;
      if (input.down('KeyC')) target = -2.6;
      v.y += (target - v.y) * (1 - Math.exp(-dt * 5));
      // Sortie de l'eau : saut quand on touche un bord en surface
      if (input.justPressed('Space') && this.hitWall && this.waterDepth < H * 0.95) { v.y = JUMP_V * 0.9; this.mode = 'air'; }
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
      this.char.bounce(-Math.min(9, impact * 0.55));
      if (impact > 17) {
        // Dégâts de chute
        this.game.combat.hit(this, { damage: (impact - 17) * 3.5, kind: 'fall' });
        this.game.particles.burst(this.position, { n: 10, color: '#f3ead8', speed: 3, up: 1.5, size: 0.14 });
      } else if (impact > 6) this.game.audio?.sfx.land(), this.game.particles.burst(this.position, { n: 4, color: '#f3ead8', speed: 1.5, up: 1, size: 0.1, life: 0.35 });
      if (this.mode === 'glide') this.mode = 'ground';
    }
    if (this.onGround && this.mode !== 'swim') this.mode = 'ground';

    // Orientation : vers la direction de déplacement
    const hs = Math.hypot(v.x, v.z);
    if (this.lockOn && !this.attack) {
      // Reste tourné vers l'adversaire
      const foe = this.game.cam.target;
      const target = Math.atan2(foe.position.x - this.position.x, foe.position.z - this.position.z);
      let d = target - this.facing;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.facing += d * Math.min(1, dt * 10);
    } else if (hs > 0.3 && (moving || this.mode === 'glide') && !this.attack && !this.roll && !this.guarding) {
      const target = Math.atan2(v.x, v.z);
      let d = target - this.facing;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.facing += d * Math.min(1, dt * (this.mode === 'ground' ? 14 : 6));
    }
    this.root.rotation.y = this.facing;
    // Inclinaison dans les virages en planeur
    this.root.rotation.z = this.mode === 'glide' ? THREE.MathUtils.clamp(-axis.x * 0.25, -0.3, 0.3) : 0;


    // Expression d'ambiance
    if (this.mode !== wasMode && !this.char.exprBusy) {
      if (this.mode === 'glide') this.char.setExpression('happy');
      else if (wasMode === 'glide' || this.mode === 'ground') this.char.setExpression('neutral');
      if (this.mode === 'swim') this.char.setExpression('surprised', 0.6);
    }

    this._updateGlider(dt);
    const wm = this.weaponModel.right;
    if (wm?.userData.tip) this.trail.update(wm.userData.base, wm.userData.tip, !!this.attack && this.attack.h.near('impact', 0.04, 0.03));
    else this.trail.update(this.root, this.root, false);
    // Clignotement pendant l'invulnérabilité après un coup
    this.char.body.visible = !(this.invuln > 0 && !this.roll && Math.floor(this.invuln * 20) % 2 === 0);
    // Les clips de nage sont centrés sur la racine : on remonte le modèle à la surface
    const lift = this.mode === 'swim' && this.char.isGltf ? this.waterDepth - 0.15 : 0;
    this.swimLift = (this.swimLift || 0) + (lift - (this.swimLift || 0)) * (1 - Math.exp(-dt * 6));
    this.char.body.position.y = this.visualY + this.swimLift;
    this.char.anim.setLocomotion({
      speed: hs, run: THREE.MathUtils.clamp((hs - WALK) / (RUN - WALK), 0, 1),
      grounded: this.mode === 'ground', vy: v.y, mode: this.celebrate ? 'victory' : this.mode,
      guard: this.guarding, stunned: this.stunT > 0,
      strafe: this.lockOn && !this.attack ? localMove(v.x, v.z, this.facing) : null,
    });
    this.char.anim.update(dt);
  }

  _combat(dt, input, cam, wish, moving) {
    const grounded = this.mode === 'ground';
    const g = this.game;
    const face = (x, z) => { this.facing = Math.atan2(x, z); };
    const canAct = (this.mode === 'ground' || this.mode === 'air') && this.stunT <= 0 && !this.grabbed;

    // Changement d'arme (temporaire, avant le système d'objets) : X
    // X : arme suivante parmi celles possédées
    if (input.justPressed('KeyX') && !this.attack && this.weapons.length > 1) {
      const i = this.weapons.indexOf(this.weapon.id);
      this.setWeapon(WEAPONS[this.weapons[(i + 1) % this.weapons.length]]);
    }
    // V : style de combat suivant parmi ceux possédés
    if (input.justPressed('KeyV') && this.styles.length > 1 && !this.attack) {
      this.setStyle(this.styles[(this.styles.indexOf(this.style) + 1) % this.styles.length]);
    }
    // Sorts : touches 1, 2, 3
    ['Digit1', 'Digit2', 'Digit3'].forEach((k, i) => {
      if (input.justPressed(k) && canAct && !this.attack && !this.grab) this.game.spells.cast(this, i);
    });

    // ---------- Esquive directionnelle (C au sol) ----------
    if (this.roll) {
      const h = this.roll.h;
      if (h.in('iframes')) this.invuln = Math.max(this.invuln, 0.02);
      if (h.done || h.cancelled) this.roll = null;
    } else if (grounded && canAct && input.justPressed('KeyC') && this.vitals.spend(ROLL.cost * this.stats.dodgeCostMult)) {
      // Direction relative à la caméra : avant = roulade, arrière / côtés = pas d'esquive
      const axis = input.moveAxis();
      const f = cam.forward(), r = new THREE.Vector3(-f.z, 0, f.x);
      let anim = 'dodgeBack', dir = f.clone().negate();
      if (axis.y > 0) { anim = 'dodgeFwd'; dir = wish.clone(); }
      else if (axis.x < 0) { anim = 'dodgeLeft'; dir = r.clone().negate(); }
      else if (axis.x > 0) { anim = 'dodgeRight'; dir = r.clone(); }
      else if (axis.y < 0) { anim = 'dodgeBack'; dir = f.clone().negate(); }
      // Pas latéraux / arrière : on garde le regard vers l'avant de la caméra
      if (anim === 'dodgeFwd') face(dir.x, dir.z); else face(f.x, f.z);
      this.attack = null;
      this.roll = { dir: dir.normalize(), h: this.char.anim.play(anim), speed: anim === 'dodgeFwd' ? 8 : 9.5 };
      g.audio?.sfx.dodge();
      g.particles.burst(this.position, { n: 6, color: '#f3ead8', speed: 2, up: 1, size: 0.12, life: 0.4 });
      return;
    }
    if (this.roll) return;

    // ---------- Garde (clic droit maintenu) ----------
    const wantGuard = input.mouse.buttons.has(2) && canAct && !this.attack && !this.grab;
    if (wantGuard) {
      if (!this.guarding) this.guardT = 0;
      this.guarding = true;
      this.guardT += dt;
      const f = cam.forward();
      face(f.x, f.z);
    } else this.guarding = false;

    /*
      Clic gauche : coup léger au relâchement ; maintenu 0,35 s = attaque lourde chargée
      (dégâts et posture ×). F = pieds.
    */
    if (input.mouse.clicked.has(0)) { this.lmb = 0; this.lmbHeld = true; }
    if (this.lmbHeld) {
      if (input.mouse.buttons.has(0)) {
        this.lmb += dt;
        if (this.lmb > 0.15 && Math.random() < 0.4) g.particles.burst(this.char.socket('hand_r').getWorldPosition(new THREE.Vector3()), { n: 1, color: '#ffd25e', speed: 1, up: 1, size: 0.07, life: 0.25, gravity: -2 });
        if (this.lmb >= 0.35 && canAct && !this.attack && !this.guarding) { this.lmbHeld = false; this._startHeavy(cam); }
      } else { this.lmbHeld = false; this.comboBuffer = 0.3; this.bufferedSet = 'moves'; }
    }
    if (input.justPressed('KeyF')) { this.comboBuffer = 0.3; this.bufferedSet = 'kicks'; }
    else if (!input.mouse.clicked.has(0)) this.comboBuffer -= dt;

    // Exécution : adversaire à la garde brisée, à portée → R
    const foe = g.cam.target;
    this.canExecute = !!(foe?.alive && foe.posture?.broken > 0 && foe.position.distanceTo(this.position) < 3.2);
    if (this.canExecute && input.justPressed('KeyR') && canAct) { this._execute(foe); return; }

    // Riposte : clic pendant la fenêtre qui suit un contre parfait
    if (this.counterT > 0 && this.comboBuffer > 0 && canAct) {
      this.counterT = 0;
      this.guarding = false;
      this.comboBuffer = 0;
      this._startCounter();
    }

    // ---------- Saisie / projection (R) ----------
    if (this.grab) this._updateGrab(dt);
    else if (input.justPressed('KeyR') && grounded && canAct && !this.attack && this.vitals.spend(12)) {
      this.grab = { h: this.char.anim.play('grab'), target: null, phase: 'reach' };
      this._magnet(2.2);
    }

    // ---------- Combos ----------
    if (this.attack) {
      const a = this.attack;
      const m = a.move, h = a.h;
      // Ruée de la riposte vers la cible
      if (m.dash && h.in('dash')) {
        const sp = a.dashSpeed ?? m.dash * 2;
        this.velocity.x = Math.sin(this.facing) * sp;
        this.velocity.z = Math.cos(this.facing) * sp;
      }
      // Fenêtre d'impact : hitbox sphérique sur l'os qui frappe (poing, pied, lame)
      if (h.in('impact')) {
        const c = this._effectorPos(m);
        for (const t of g.combat.querySphere(c, m.radius, this.team)) {
          if (a.hits.has(t)) continue;
          a.hits.add(t);
          if (m.finisher && a.hits.size === 1) this._finisherFx();
          g.combat.hit(t, {
            damage: m.damage * this._dmgMult(a, m), from: this.position, source: this, kind: 'melee', finisher: !!m.finisher,
            heavy: !!m.heavy, postureMult: m.postureMult, execution: !!m.execution,
            dir: new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing)),
          });
        }
        if (m.finisher && !a.shook && grounded) { a.shook = true; g.cam.shake(0.15); g.particles.burst(c.setY(this.position.y + 0.1), { n: 10, color: '#f3ead8', speed: 4, up: 1.5, size: 0.12 }); }
      }
      // Enchaînement : même série ou bascule poings <-> pieds
      if (this.comboBuffer > 0 && a.i >= 0 && a.set !== 'heavy' && h.passed('chain')) {
        const set = this.bufferedSet;
        const list = this.weapon[set];
        const next = set === a.set ? a.i + 1 : Math.min(a.i + 1, list.length - 1);
        if (next < list.length) this._startMove(set, next, cam);
      } else if (h.done || h.cancelled) this.attack = null;
    } else if (this.comboBuffer > 0 && canAct && !this.guarding && !this.grab) {
      this._startMove(this.bufferedSet, 0, cam);
    }

    // ---------- Ki (E) : tap = onde, maintien = charge puis tir puissant ----------
    if (input.justPressed('KeyE') && canAct && this.throwCd <= 0 && !this.charge) {
      this.charge = { t: 0 };
    }
    if (this.charge) {
      const c = this.charge;
      c.t += dt;
      if (c.t > 0.3 && !c.anim) {
        c.anim = true;
        this.char.anim.play('charge');
        g.hud.callout('CHARGE…', '#9fe8ff');
      }
      if (c.anim && c.t > 0.83 && !c.hold) { c.hold = this.char.anim.play('chargeHold'); }
      if (c.anim) {
        if (Math.random() < 0.5) g.particles.burst(this.char.socket('hand_r').getWorldPosition(new THREE.Vector3()), { n: 1, color: '#9fe8ff', speed: 1, up: 1, size: 0.08, life: 0.3, gravity: -2 });
        this.vitals.staminaDelay = 0.5;
      }
      if (!input.down('KeyE')) {
        const power = c.anim ? Math.min(2.6, 1 + c.t) : 1;
        this.charge = null;
        if (this.vitals.spend(KI_WAVE.cost * this.stats.kiCostMult * (power > 1 ? 1.6 : 1))) {
          this.throwCd = KI_WAVE.cooldown * this.stats.kiCdMult;
          const f = cam.forward();
          face(f.x, f.z);
          this.throwH = this.char.anim.play('ki');
          this.throwPower = power;
        } else this.char.anim.stopUpper();
      }
    }
    if (this.throwH) {
      const h = this.throwH;
      if (h.cancelled) this.throwH = null;
      else if (h.passed('release')) {
        this.throwH = null;
        const from = this.char.socket('hand_r').getWorldPosition(new THREE.Vector3());
        from.y += 0.1;
        const target = cam.aimPoint(60);
        const k = KI_WAVE, pw = this.throwPower || 1;
        const dir = target.sub(from);
        // Style du Faucon : trois ondes en éventail
        const angles = this.stats.kiTriple > 0 ? [-0.18, 0, 0.18] : [0];
        for (const a of angles) {
          const d = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
          g.projectiles.spawn({ from: from.clone(), dir: d, speed: k.speed, gravity: 0, damage: k.damage * this.stats.kiMult * pw, team: 'player', color: pw > 1 ? '#c9f4ff' : k.color, radius: k.radius * Math.sqrt(pw), owner: this });
        }
        if (pw > 1.5) { g.cam.kick(5); g.cam.shake(0.15); }
        g.audio?.sfx.ki();
      }
    }
  }

  // Position monde de l'os qui frappe (ou devant le perso si non défini)
  _effectorPos(m) {
    const p = new THREE.Vector3();
    if (m.effector === 'blade' && this.weaponModel.right?.userData.tip) {
      // Milieu entre la poignée et la pointe : la lame entière touche
      const a = this.weaponModel.right.userData.tip.getWorldPosition(p);
      const b = this.weaponModel.right.userData.base.getWorldPosition(new THREE.Vector3());
      return a.lerp(b, 0.3);
    }
    if (m.effector === 'body') return p.copy(this.position).setY(this.position.y + 1.0);
    if (m.effector && this.char.isGltf) {
      const bone = this.char.model.getObjectByName(m.effector);
      if (bone) return bone.getWorldPosition(p);
    }
    p.copy(this.position);
    p.x += Math.sin(this.facing) * m.reach;
    p.z += Math.cos(this.facing) * m.reach;
    p.y += 1.1;
    return p;
  }

  /*
    Magnétisme : choisit l'ennemi le plus pertinent devant soi (distance + angle) dans `range`,
    se tourne vers lui et renvoie { target, dist } pour caler l'élan.
  */
  _magnet(range = 3.2, cone = 1.2) {
    const f = this.game.cam.forward();
    let best = null, score = Infinity, bd = 0;
    for (const t of this.game.combat.targets) {
      if (t === this || !t.alive || t.team === this.team) continue;
      const dx = t.position.x - this.position.x, dz = t.position.z - this.position.z;
      const d = Math.hypot(dx, dz);
      if (d > range) continue;
      const ang = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - Math.atan2(f.x, f.z)), Math.cos(Math.atan2(dx, dz) - Math.atan2(f.x, f.z))));
      if (ang > cone) continue;
      const sc = d + ang * 2;
      if (sc < score) { score = sc; best = t; bd = d; }
    }
    if (best) this.facing = Math.atan2(best.position.x - this.position.x, best.position.z - this.position.z);
    return best ? { target: best, dist: bd } : null;
  }

  // Saisie : on attrape la cible pendant l'impact, on la soulève puis on la projette
  _updateGrab() {
    const gr = this.grab;
    const g = this.game;
    const fwd = new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing));
    if (gr.phase === 'reach') {
      if (gr.h.in('impact') && !gr.target) {
        const c = this._effectorPos({ effector: 'hand_r', reach: 0.8 });
        const t = g.combat.querySphere(c, 0.7, this.team).find((m) => m.grabbedBy !== undefined && !m.isBoss);
        if (t) { gr.target = t; t.grabbedBy = this; t.onGrabbed?.(); g.hitstop = 0.05; }
      }
      if (gr.h.done || gr.h.cancelled) {
        if (!gr.target) { this.grab = null; return; }
        gr.phase = 'hurl';
        gr.h = this.char.anim.play('hurl');
      }
    }
    if (gr.target) {
      // La cible suit la main droite pendant la saisie
      const hand = this.char.socket('hand_r').getWorldPosition(new THREE.Vector3());
      gr.target.position.set(hand.x, hand.y - 1.0, hand.z);
      gr.target.velocity.set(0, 0, 0);
    }
    if (gr.phase === 'hurl' && gr.h.passed('release') && gr.target) {
      const t = gr.target;
      t.grabbedBy = null;
      gr.target = null;
      this._finisherFx();
      g.combat.hit(t, { damage: 24 * this.stats.meleeMult, from: this.position, source: this, kind: 'melee', finisher: true, dir: fwd, throwForce: 14 });
    }
    if (gr.phase === 'hurl' && (gr.h.done || gr.h.cancelled)) {
      if (gr.target) gr.target.grabbedBy = null;
      this.grab = null;
    }
  }

  // Effet de ralenti propre à l'arme sur un finisher
  _finisherFx() {
    const fx = this.weapon.finisherFx;
    const g = this.game;
    g.slowmo(fx.slowmo, fx.duration);
    g.audio?.sfx.finisher();
    g.hud.callout(fx.callout, fx.color);
    g.hud.speedBurst(fx.duration);
    g.cam.kick(10);
    // Onde de choc de l'arme (gants...) : ×2 avec la synergie Griffe de l'ours
    if (fx.shockwave) {
      const k = this.syn.griffeOurs ? 2 : 1;
      g.vfx.blast(this.position, fx.shockwave.radius * (k > 1 ? 1.3 : 1), fx.color);
      g.combat.area(this.position, fx.shockwave.radius * (k > 1 ? 1.3 : 1), fx.shockwave.damage * k * this._weaponMult(), this, { kind: 'relic' });
    }
  }

  // Multiplicateurs de dégâts de mêlée : stats, finisher, riposte, niveau d'arme
  _dmgMult(a, m) {
    return this.stats.meleeMult * (m.finisher ? this.stats.finisherMult : 1) * (a.set === 'counter' ? this.stats.counterMult : 1) * this._weaponMult();
  }
  _weaponMult() { return 1 + 0.2 * ((this.weaponLevels[this.weapon.id] || 1) - 1); }

  // Riposte : se tourne vers l'ennemi le plus proche (≤ 9 m) et fonce dessus
  _startCounter() {
    const m = this.weapon.counter;
    let best = null, bd = 81;
    for (const t of this.game.combat.targets) {
      if (t === this || !t.alive || t.team === this.team) continue;
      const d = (t.position.x - this.position.x) ** 2 + (t.position.z - this.position.z) ** 2;
      if (d < bd) { bd = d; best = t; }
    }
    this.attack = { move: m, i: -1, set: 'counter', hits: new Set(), h: this.char.anim.play(m.anim) };
    if (best) {
      this.facing = Math.atan2(best.position.x - this.position.x, best.position.z - this.position.z);
      const dashT = this.attack.h.ev.dash ? (this.attack.h.ev.dash[1] / this.attack.h.speed) : 0.14;
      this.attack.dashSpeed = Math.min(50, Math.max(0, Math.sqrt(bd) - 1.1) / dashT);
    }
    this.game.particles.burst(this.position, { n: 8, color: '#9fe8ff', speed: 3, up: 1, size: 0.12, life: 0.4 });
  }

  // Attaque lourde : coup final de l'arme, renforcé (dégâts ×1,3, posture ×2)
  _startHeavy(cam) {
    const fin = this.weapon.moves[this.weapon.moves.length - 1];
    const m = { ...fin, damage: fin.damage * 1.3, heavy: true, postureMult: 2, finisher: false, cost: fin.cost * 1.2 };
    if (!this.vitals.spend(m.cost * this.stats.costMult)) return;
    const mag = this._magnet(3.6);
    if (!mag) { const f = cam.forward(); this.facing = Math.atan2(f.x, f.z); }
    this.attack = { move: m, i: -1, set: 'heavy', hits: new Set(), h: this.char.anim.play(m.anim) };
    this.char.anim.setSpeed(this.attack.h, this.attack.h.speed * 0.85);
    const sp = mag ? Math.min(Math.max(0, mag.dist - (m.range || 1.1)) / LUNGE_T, m.lunge * 4) : m.lunge;
    this.attack.lunge = { x: Math.sin(this.facing) * sp, z: Math.cos(this.facing) * sp, t: LUNGE_T };
    this.game.audio?.sfx.whoosh(true);
  }

  // Exécution cinématique sur un adversaire à la garde brisée
  _execute(foe) {
    const g = this.game;
    this.facing = Math.atan2(foe.position.x - this.position.x, foe.position.z - this.position.z);
    const m = { ...this.weapon.counter, damage: foe.vitals.maxHp * 0.22 + 30, finisher: true, execution: true, radius: 1.4 };
    this.attack = { move: m, i: -1, set: 'counter', hits: new Set(), h: this.char.anim.play(m.anim) };
    const d = Math.max(0, foe.position.distanceTo(this.position) - 1.1);
    this.attack.dashSpeed = d / 0.14;
    this.invuln = 1.2;
    g.slowmo(0.25, 0.9);
    g.cam.kick(14);
    g.hud.callout('EXÉCUTION !', '#ff5a5a');
    g.hud.speedBurst(0.9);
    g.audio?.sfx.finisher();
  }

  _startMove(set, i, cam) {
    const m = this.weapon[set][i];
    if (!this.vitals.spend(m.cost * this.stats.costMult)) { this.comboBuffer = 0; return; }
    this.comboBuffer = 0;
    // Magnétisme vers la cible ; sinon on frappe dans la direction de la caméra
    const mag = this._magnet(3.4);
    if (!mag) { const f = cam.forward(); this.facing = Math.atan2(f.x, f.z); }
    const fx = Math.sin(this.facing), fz = Math.cos(this.facing);
    this.attack = { move: m, i, set, hits: new Set(), h: this.char.anim.play(m.anim) };
    this.game.audio?.sfx.whoosh(!!m.finisher);
    // Vitesse propre à l'arme × vitesse d'attaque (reliques)
    const k = (m.speed || 1) * this.stats.attackSpeed;
    if (k !== 1) this.char.anim.setSpeed(this.attack.h, this.attack.h.speed * k);
    if (this.mode === 'ground') {
      // Élan : vitesse imposée pendant LUNGE_T, calée pour finir à bonne distance de la cible
      const want = mag ? Math.max(0, mag.dist - (m.range || 1.1)) : m.lunge * LUNGE_T;
      const sp = Math.min(want / LUNGE_T, m.lunge * 4);
      this.attack.lunge = { x: fx * sp, z: fz * sp, t: LUNGE_T };
    }
  }

  setWeapon(w) {
    this.weapon = w;
    this._mountWeapon();
    this.game.hud.callout(w.name, '#fff1c9');
  }

  // Remplace le modèle d'arme dans les mains (sockets weapon_r / weapon_l ou mains)
  _mountWeapon() {
    for (const m of [this.weaponModel.right, this.weaponModel.left]) m?.parent?.remove(m);
    this.weaponModel = buildWeaponModel(this.weapon.model);
    const { right, left, onHands, socket } = this.weaponModel;
    if (right) this.char.socket(socket || (onHands ? 'hand_r' : 'weapon_r')).add(right);
    if (left) this.char.socket(onHands ? 'hand_l' : 'weapon_l').add(left);
  }

  // Nouvelle arme, ou fusion (+1 niveau, +20 % de dégâts par niveau) si déjà possédée
  addWeapon(id) {
    if (!this.weapons.includes(id)) { this.weapons.push(id); this.weaponLevels[id] = 1; }
    else this.weaponLevels[id] = Math.min(3, (this.weaponLevels[id] || 1) + 1);
    this.setWeapon(WEAPONS[id]);
    this.game.synergies?.refresh();
  }
  // Nouveau sort (emplacement libre) ou montée de niveau d'un sort possédé
  addSpell(id) {
    const s = this.spells.find((x) => x.id === id);
    if (s) s.level = Math.min(SPELLS[id].levels.length, s.level + 1);
    else if (this.spells.length < MAX_SPELL_SLOTS) this.spells.push({ id, level: 1, cd: 0, max: 1 });
    this.game.synergies?.refresh();
  }
  // Nouvelle relique, ou fusion (niveau +1, effet renforcé ; apply cumulé)
  addRelic(id) {
    if (this.relics.includes(id)) {
      if ((this.relicLevels[id] || 1) >= MAX_RELIC_LEVEL) return;
      this.relicLevels[id] = (this.relicLevels[id] || 1) + 1;
    } else { this.relics.push(id); this.relicLevels[id] = 1; }
    RELICS[id].apply?.(this);
    this.game.synergies?.refresh();
  }
  gainKi(kind) {
    const n = kind === 'parry' ? KI.perParry : kind === 'finisher' ? KI.perFinisher : KI.perHit;
    this.ki = Math.min(this.kiMax, this.ki + n * this.stats.kiGain);
  }

  // ---------- Styles de combat ----------
  addStyle(id) {
    if (!this.styles.includes(id)) this.styles.push(id);
    this.setStyle(id);
  }
  // Retire les modificateurs de l'ancien style, applique ceux du nouveau
  setStyle(id) {
    for (const [k, v] of Object.entries(STYLES[this.style].mods)) this.stats[k] -= v;
    this.style = id;
    const st = STYLES[id];
    for (const [k, v] of Object.entries(st.mods)) this.stats[k] += v;
    this.aura.material.color.set(st.color);
    this.game.hud.callout(st.name, st.color);
    this.game.particles.burst(this.position.clone().setY(this.position.y + 1), { n: 16, color: st.color, speed: 3, up: 2, size: 0.1, life: 0.5 });
    this.game.synergies?.refresh();
  }


  _updateGlider(dt) {
    const g = this.glider;
    const open = this.mode === 'glide';
    const target = open ? 1 : 0.001;
    const s = g.scale.x + (target - g.scale.x) * (1 - Math.exp(-dt * (open ? 14 : 20)));
    g.scale.setScalar(s);
    g.visible = s > 0.01;
    // Léger roulis de la voile
    g.rotation.z = Math.sin(this.char.anim.time * 2.1) * 0.05;
  }
}
