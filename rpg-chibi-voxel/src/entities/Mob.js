import * as THREE from 'three';
import { createCharacter } from './character/createCharacter.js';
import { localMove } from './character/AnimationController.js';
import { ACCESSORIES, mergeAccessories } from './Accessories.js';
import { Alert, GroundZone } from './Telegraph.js';
import { Vitals } from '../systems/Vitals.js';
import { moveBody } from '../world/VoxelPhysics.js';
import { B } from '../world/blocks.js';
import { ARCHETYPES, BESTIARY } from '../data/mobs.js';

const GRAVITY = 24;

// Boss final : patterns et rythme par phase (wind = durée d'armé ×, spd = vitesse ×)
const FINAL_PATTERNS = {
  1: ['punch', 'punch', 'slam', 'charge', 'punch', 'volley'],
  2: ['punch', 'volley', 'slam', 'summon', 'charge', 'volley', 'punch'],
  3: ['teleport', 'rings', 'punch', 'volley', 'teleport', 'slam', 'charge', 'rings'],
};
const PHASE = { 1: { wind: 1, spd: 1 }, 2: { wind: 0.85, spd: 1.15 }, 3: { wind: 0.7, spd: 1.3 } };

// Actions d'animation selon le type de modèle (glTF humain ou ancien rig chibi)
const ANIMS = {
  gltf: { punch: ['mobJab', 'mobCross', 'mobHook'], charge: 'mobDash', shoot: 'mobThrow', leap: 'mobLeap', slam: 'mobSlam', bossPunch: ['mobHook', 'mobCross'] },
  chibi: { punch: ['slash1', 'slash2'], charge: 'counter', shoot: 'throw', leap: null, slam: 'slam', bossPunch: ['slash1', 'slash2'] },
};
const tmp = new THREE.Vector3();

/*
  Mob générique piloté par les données (archétype + variante).
  Machine à états : spawn > chase > windup (télégraphe) > attack > recover
                    + réactions : hurt (flinch), launched (projeté), down, stagger (après contre), dead.
  `level` multiplie vie et dégâts (difficulté croissante des vagues).
*/
export class Mob {
  constructor(game, variant, pos, { level = 1, boss = false, scale = null, hpMult = 1, final = false } = {}) {
    this.game = game;
    this.variant = variant;
    const A = (this.A = { ...ARCHETYPES[variant.archetype] });
    if (scale) A.scale = scale;
    this.kind = variant.archetype;
    this.isBoss = boss || this.kind === 'boss';
    this.name = variant.name;
    this.level = level;
    this.team = 'enemy';
    const sc = (this.scale = A.scale || 1);
    const human = variant.model === 'gltf';
    this.radius = (human ? 0.35 : 0.32) * sc;
    this.height = (human ? 1.75 : 1.4) * sc;
    this.halfWidth = (human ? 0.3 : 0.28) * sc;
    this.stepHeight = 1;
    this.vitals = new Vitals({ hp: Math.round(A.hp * hpMult * (1 + (level - 1) * 0.35)) });
    this.damageMult = 1 + (level - 1) * 0.2;
    this.velocity = new THREE.Vector3();
    this.onGround = false;
    this.invuln = 0;
    this.facing = Math.random() * Math.PI * 2;
    this.state = 'spawn';
    this.t = 0;
    this.poise = 0;
    this.cooldown = 0.5 + Math.random();
    this.patternI = 0;
    this.removed = false;
    this.grabbedBy = null; // saisi par le joueur (null = saisissable)
    this.status = {}; // effets d'état : burn, slow, freeze, stun
    // Boss final : 3 phases (seuils 66 % / 33 % de vie), patterns de plus en plus agressifs
    this.final = final;
    this.phase = 1;

    // Visuel : personnage derrière l'interface Character (modèle choisi par la variante)
    this.char = createCharacter({ model: variant.model || 'chibi', shoes: variant.outfit, headR: 0.36, height: 1.78, ...variant, flash: true });
    if (this.char.isGltf) {
      for (const acc of variant.accessories || []) ACCESSORIES[acc]?.(this.char, variant.acc || {});
      mergeAccessories(this.char);
    }
    this.anims = ANIMS[this.char.isGltf ? 'gltf' : 'chibi'];
    this.root = this.char.root;
    this.root.scale.setScalar(sc);
    this.position = this.root.position.copy(pos);
    this.alert = new Alert(this.char.socket('overhead'), this.char.isGltf ? 0 : 1.75);
    this.zone = new GroundZone(game.scene, this.kind === 'jumper' || this.kind === 'boss' ? 'circle' : 'lane');
    if (this.kind === 'boss') this.lane = new GroundZone(game.scene, 'lane');
    if (final) this.ringZones = [0, 1, 2].map(() => new GroundZone(game.scene, 'circle'));
    this.flash = 0;
    this.dizzy = this._buildDizzy();
    game.scene.add(this.root);
    game.combat.add(this);
    // Apparition : sort du sol
    // Apparition : un humain se relève du sol, l'ancien rig grossit
    if (this.char.isGltf) this.char.anim.play('getUp');
    else this.char.spawnScale(0.01);
    game.particles.burst(pos.clone().setY(pos.y + 0.2), { n: 10, color: variant.outfit, speed: 2.5, up: 3, size: 0.12, life: 0.5 });
  }

  get alive() { return this.vitals.alive; }

  // Ombre portée réelle seulement de près (sinon tache d'ombre simple, voir Game)
  setShadow(on) {
    if (this.castsShadow === on) return;
    this.castsShadow = on;
    this.char.model?.traverse((o) => { if (o.isSkinnedMesh) o.castShadow = on; });
  }

  // Étoiles de vertige (étourdi après un contre parfait)
  _buildDizzy() {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), new THREE.MeshBasicMaterial({ color: '#ffd25e' }));
      const a = (i / 3) * Math.PI * 2;
      s.position.set(Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3);
      g.add(s);
    }
    g.position.y = this.char.isGltf ? -0.1 : 1.65;
    g.visible = false;
    this.char.socket('overhead').add(g);
    return g;
  }

  // ---------- Réactions ----------
  stagger(duration) {
    if (!this.alive) return;
    this._cancelAttack();
    this.state = 'stagger';
    this.t = duration * (this.isBoss ? 0.7 : 1);
    this.char.setExpression('hurt', this.t);
  }

  /*
    Effets d'état (sorts, reliques) :
      burn { t, dps }  dégâts sur la durée     slow { t, f }  vitesse × f
      freeze { t }     gelé sur place          stun { t }     étourdi
  */
  addStatus(type, p) {
    if (!this.alive) return;
    this.status[type] = { ...p, acc: 0 };
    if ((type === 'freeze' || type === 'stun') && !this.isBoss) {
      this._cancelAttack();
      if (this.state !== 'launched' && this.state !== 'down') { this.state = 'stagger'; this.t = Math.max(this.t, p.t); }
    }
  }
  _updateStatus(dt) {
    const st = this.status, g = this.game;
    for (const k in st) { st[k].t -= dt; if (st[k].t <= 0) delete st[k]; }
    if (st.burn) {
      st.burn.acc += dt;
      if (st.burn.acc >= 0.5) {
        st.burn.acc -= 0.5;
        g.combat.hit(this, { damage: st.burn.dps * 0.5, kind: 'status', source: g.player });
        g.particles.burst(this.position.clone().setY(this.position.y + 1), { n: 3, color: '#ff8f4a', speed: 0.8, up: 2, size: 0.08, life: 0.4, gravity: -3 });
      }
    }
    // Ralenti / gel : vitesse des déplacements et des animations
    this.speedMult = st.freeze ? 0 : st.slow ? st.slow.f : 1;
    this.char.anim.timeScale = st.freeze ? 0 : this.speedMult;
    const phaseTint = this.dangerTint || this.phaseTintColor || (this.final && this.phase > 1 ? (this.phase >= 3 ? '#ff3a3a' : '#ff9a4a') : null);
    this.char.setTint(st.freeze ? '#7fc8ff' : st.burn ? '#ff7a3a' : st.slow ? '#9fd8ff' : phaseTint, st.freeze ? 0.55 : phaseTint && !st.burn && !st.slow ? (this.phase >= 3 ? 0.35 : 0.2) : 0.3);
  }

  onGrabbed() {
    this._cancelAttack();
    this.state = 'grabbed';
    this.char.setExpression('surprised', 1);
  }

  onHit(info) {
    this.flash = info.kind === 'status' ? 0.4 : 1;
    if (!this.alive) return this._die(info);
    if (info.kind === 'status') return; // brûlure : pas de réaction
    if (info.throwForce) {
      // Projeté par une saisie : vole loin, retombe au sol
      this._cancelAttack();
      this.state = 'launched';
      this.velocity.set(info.dir.x * info.throwForce, 7, info.dir.z * info.throwForce);
      this.onGround = false;
      this.char.anim.play(this.char.isGltf ? 'knockdown' : 'hurt');
      return;
    }
    this.poise += info.damage;
    const k = info.blocked ? 0 : 1;
    // Super-armure : seul un finisher ou une grosse accumulation interrompt le boss
    const breaks = !this.A.superArmor || info.finisher || this.poise >= this.A.poise;
    if (this.state === 'stagger') { this.char.bounce(-2); return; }
    if (info.finisher && !this.isBoss) {
      // Finisher : projeté en l'air et en arrière
      this._cancelAttack();
      this.state = 'launched';
      this.velocity.set(info.dir.x * 9, 8, info.dir.z * 9);
      this.onGround = false;
      this.char.anim.play(this.char.isGltf ? 'knockdown' : 'hurt');
      return;
    }
    if (breaks) {
      this.poise = 0;
      this._cancelAttack();
      if (this.state === 'launched') {
        // Jongle : un coup en l'air relance un peu
        this.velocity.y = Math.max(this.velocity.y, 4.5);
      } else {
        this.state = 'hurt';
        this.t = this.isBoss ? 0.25 : 0.38;
      }
      this.velocity.x += info.dir.x * 4 * k / this.scale;
      this.velocity.z += info.dir.z * 4 * k / this.scale;
      if (this.state !== 'launched') this.char.anim.play(this._hitAnim(info.dir, info.damage >= 20));
    } else this.char.bounce(-2.5);
  }

  // Réaction directionnelle : dir = sens de la poussée reçue
  _hitAnim(dir, heavy) {
    if (!this.char.isGltf) return 'hurt';
    if (heavy) return 'hitHeavy';
    const d = Math.atan2(dir.x, dir.z) - this.facing;
    const a = Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
    if (a > 2.3) return 'hitFront';
    if (a < 0.8) return 'hitBack';
    const side = Math.sin(this.facing) * dir.z - Math.cos(this.facing) * dir.x;
    return side > 0 ? 'hitRight' : 'hitLeft';
  }

  _die(info) {
    this.burningOnDeath = !!this.status.burn;
    this.status = {};
    this.char.setTint(null);
    this.char.anim.timeScale = 1;
    this.state = 'dead';
    this.t = this.char.isGltf ? 1.8 : 0.45;
    this.char.anim.stop();
    this._cancelAttack();
    this.game.combat.remove(this);
    this.velocity.set(info.dir.x * 6, 6, info.dir.z * 6);
    this.char.setExpression('hurt');
    this.game.onMobKilled?.(this);
  }

  _cancelAttack() {
    this.ringZones?.forEach((z) => z.hide());
    this.alert.hide();
    this.zone.hide();
    this.lane?.hide();
    this.attack = null;
  }

  // ---------- IA ----------
  update(dt) {
    const g = this.game;
    const p = g.player;
    const v = this.velocity;
    this._updateStatus(dt);
    // Gelé : le temps de l'IA s'arrête aussi (le mob reste figé)
    if (this.status.freeze && this.state !== 'dead') {
      this.char.setFlash(this.flash = Math.max(0, this.flash - dt * 7));
      this.char.anim.update(dt);
      return;
    }
    if (this.final && this.alive) this._checkPhase();
    this.t -= dt;
    if (this.cooldown > 0) this.cooldown -= dt;
    if (this.invuln > 0) this.invuln -= dt;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 7);
    this.char.setFlash(this.flash);
    this.dizzy.visible = this.state === 'stagger';
    if (this.dizzy.visible) this.dizzy.rotation.y += dt * 6;

    const dx = p.position.x - this.position.x, dz = p.position.z - this.position.z;
    const dist = Math.hypot(dx, dz);
    const toPlayer = Math.atan2(dx, dz);
    let wish = 0, wishDir = toPlayer, speed = this.A.speed, turn = 8;

    if (this.grabbedBy) {
      // Tenu par le joueur : pas d'IA ni de physique (position imposée par la saisie)
      this.root.rotation.y = this.facing;
      this.char.anim.setLocomotion({ speed: 0, run: 0, grounded: false, vy: 0, mode: 'air', stunned: true });
      this.char.anim.update(dt);
      return;
    }
    if (this.state === 'grabbed') this.state = 'launched';

    switch (this.state) {
      case 'spawn': {
        // Grossit en 0,5 s puis passe en poursuite
        this.spawnT = (this.spawnT || 0) + dt;
        if (this.char.isGltf) {
          if (this.spawnT > 1.0) this.state = 'chase';
        } else {
          const k = Math.min(1, this.spawnT / 0.5);
          this.char.spawnScale(k);
          if (k >= 1) { this.state = 'chase'; this.char.bounce(5); }
        }
        turn = 0;
        break;
      }
      case 'chase': {
        if (!p.alive) { wish = 0; break; }
        // Duelliste : IA de duel dédiée (espacement, tournoiement, choix des attaques)
        if (this.duelAI) { [wish, wishDir] = this.duelAI(dt, dist, toPlayer); break; }
        if (this.kind === 'shooter') {
          // Garde ses distances, tourne autour du joueur
          if (dist < this.A.keep - 2) { wish = 1; wishDir = toPlayer + Math.PI; }
          else if (dist > this.A.keep + 2) wish = 1;
          else { wish = 0.6; wishDir = toPlayer + Math.PI / 2 * (this.strafe ||= Math.random() < 0.5 ? 1 : -1); }
        } else wish = dist > (this.kind === 'boss' ? 2 : 1.1) ? 1 : 0;
        if (this.cooldown <= 0 && dist < this.A.range && Math.abs(p.position.y - this.position.y) < 3) this._beginWindup(dist);
        break;
      }
      case 'windup': this._windup(dt, dist, toPlayer); turn = this.t > this.A.windup * 0.3 ? 10 : 0; wishDir = toPlayer; break;
      case 'attack': this._attack(dt); turn = 0; break;
      case 'recover':
        if (this.t <= 0) { this.state = 'chase'; this.cooldown = 0.4 + Math.random() * 0.8; }
        turn = 3;
        break;
      case 'hurt': if (this.t <= 0) this.state = 'chase'; turn = 0; break;
      case 'phaseShift':
        // Transition de phase : invulnérable, cri puis onde de choc qui repousse
        turn = 0;
        if (this.t <= 0.5 && !this.shockDone) {
          this.shockDone = true;
          g.vfx.blast(this.position, 5, this.phase >= 3 ? '#ff5a5a' : '#ffb86b');
          g.cam.shake(0.4);
          if (p.alive && this.position.distanceTo(p.position) < 5) g.combat.hit(p, { damage: 8, from: this.position, source: this, kind: 'melee' });
        }
        if (this.t <= 0) { this.state = 'chase'; this.cooldown = 0.3; }
        break;
      case 'launched':
        turn = 0;
        if (this.onGround && v.y <= 0) { this.state = 'down'; this.t = 0.6; this.char.bounce(-6); }
        break;
      case 'down':
        turn = 0;
        // Humain : au sol puis se relève (clip), invulnérable aux réactions pendant ce temps
        if (this.t <= 0 && !this.gettingUp) {
          if (this.char.isGltf) { this.gettingUp = true; this.t = 1.0; this.char.anim.play('getUp'); }
          else { this.state = 'chase'; this.char.bounce(5); }
        } else if (this.t <= 0) { this.gettingUp = false; this.state = 'chase'; }
        break;
      case 'stagger': turn = 0; if (this.t <= 0) { this.state = 'chase'; this.char.setExpression('neutral'); } break;
      case 'dead': {
        turn = 0;
        if (this.char.isGltf) {
          // Animation de mort puis le corps s'enfonce dans le sol
          if (this.t < 0.6) this.char.body.position.y = -(0.6 - this.t) * 1.2;
        } else {
          const k = Math.max(0, this.t / 0.45);
          this.char.body.scale.set(1 + (1 - k) * 0.6, k, 1 + (1 - k) * 0.6);
        }
        if (this.t <= 0) this._remove();
        break;
      }
    }

    // Orientation
    if (turn > 0) {
      // Duelliste en garde : reste tourné vers le joueur en tournant autour de lui
      const faceTo = this.duelist && this.state === 'chase' ? toPlayer : wishDir;
      let d = faceTo - this.facing;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.facing += d * Math.min(1, dt * turn);
    }
    this.root.rotation.y = this.facing;

    // Déplacement (au sol, hors attaques) + séparation entre mobs
    const ground = !['attack', 'launched', 'dead'].includes(this.state);
    if (ground) {
      let tx = Math.sin(wishDir) * speed * wish * (this.speedMult ?? 1), tz = Math.cos(wishDir) * speed * wish * (this.speedMult ?? 1);
      for (const o of g.mobs) {
        if (o === this || !o.alive) continue;
        const ox = this.position.x - o.position.x, oz = this.position.z - o.position.z;
        const d2 = ox * ox + oz * oz, min = this.radius + o.radius + 0.4;
        if (d2 < min * min && d2 > 1e-4) { const d = Math.sqrt(d2); tx += (ox / d) * 3; tz += (oz / d) * 3; }
      }
      const k = 1 - Math.exp(-dt * (this.onGround ? 10 : 2));
      v.x += (tx - v.x) * k;
      v.z += (tz - v.z) * k;
    }
    // Eau : flotte doucement
    const inWater = g.world.getBlock(Math.floor(this.position.x), Math.floor(this.position.y + 0.3), Math.floor(this.position.z)) === B.WATER;
    if (inWater) v.y += (1.5 - v.y) * (1 - Math.exp(-dt * 4));
    // Tombé à l'eau trop longtemps (projeté...) : il réapparaît dans l'arène (on ne peut pas frapper en nageant)
    this.waterT = inWater ? (this.waterT || 0) + dt : 0;
    if (this.waterT > 2.5 && g.run?.zone && this.alive) {
      const a = g.run.zone.arena;
      g.particles.burst(this.position, { n: 12, color: '#9fd8ff', speed: 2, up: 3, size: 0.12, life: 0.5 });
      this.position.set(a.x + (Math.random() - 0.5) * a.r, a.level + 1.5, a.z + (Math.random() - 0.5) * a.r);
      v.set(0, 0, 0);
      this.waterT = 0;
    }
    else v.y = Math.max(v.y - GRAVITY * (this.state === 'launched' && v.y < 0 ? 0.75 : 1) * dt, -30);
    this.canStepAir = inWater;
    moveBody(g.world, this, dt);
    // Saute par-dessus un obstacle en poursuite
    if (this.hitWall && this.onGround && this.state === 'chase' && wish > 0) v.y = 8;

    // Animation
    const hs = Math.hypot(v.x, v.z);
    this.char.anim.setLocomotion({
      speed: this.state === 'attack' && this.attack?.move !== 'charger' && this.attack?.move !== 'charge' ? 0 : hs, run: Math.min(1, hs / 6), grounded: this.onGround,
      vy: v.y, mode: this.state === 'dead' ? 'dead' : this.onGround ? 'ground' : 'air', stunned: this.state === 'stagger',
      strafe: this.duelist && this.state === 'chase' ? localMove(v.x, v.z, this.facing) : null,
    });
    // LOD : loin de la caméra, animation mise à jour moins souvent et pas d'ombre portée
    const camD = this.position.distanceTo(g.camera.position);
    this.lodSkip = camD > 40 ? 3 : camD > 22 ? 2 : 1;
    this.animAcc = (this.animAcc || 0) + dt;
    this.lodFrame = ((this.lodFrame || 0) + 1) % this.lodSkip;
    if (this.lodFrame === 0) { this.char.anim.update(this.animAcc); this.animAcc = 0; }
    this.camD = camD;
  }

  // Seuils de phase du boss final
  _checkPhase() {
    const r = this.vitals.hp / this.vitals.maxHp;
    const next = r < 0.33 ? 3 : r < 0.66 ? 2 : 1;
    if (next <= this.phase || this.state === 'phaseShift') return;
    this.phase = next;
    this._cancelAttack();
    this.state = 'phaseShift';
    this.t = 1.6;
    this.invuln = 1.6;
    this.shockDone = false;
    this.patternI = 0;
    this.A.speed *= PHASE[next].spd / PHASE[next - 1].spd;
    this.char.anim.play(this.char.isGltf ? 'charge' : 'hurt');
    this.char.setTint(next >= 3 ? '#ff3a3a' : '#ff9a4a', next >= 3 ? 0.35 : 0.2);
    this.baseTint = true;
    const g = this.game;
    g.hud.callout(next >= 3 ? 'PHASE FINALE !' : 'PHASE 2 !', next >= 3 ? '#ff5a5a' : '#ffb86b');
    g.slowmo(0.35, 0.6);
    g.hud.speedBurst(0.6);
    g.audio?.sfx.roar();
  }

  _beginWindup(dist) {
    const A = this.A;
    this.state = 'windup';
    let move = this.kind;
    if (this.kind === 'boss') {
      const pattern = this.final ? FINAL_PATTERNS[this.phase] : A.pattern;
      move = this.forceNext || pattern[this.patternI++ % pattern.length];
      this.forceNext = null;
      if (move === 'charge' && dist < 4) move = 'slam';
      if (move === 'teleport' && dist < 3) move = 'punch';
    }
    let windup = A.windup * (move === 'charge' ? 1.15 : 1) * (this.final ? PHASE[this.phase].wind : 1);
    if (this.quickWindup) { windup = this.quickWindup; this.quickWindup = 0; }
    this.attack = { move, windup, target: null };
    this.t = windup;
    // Anticipation : le clip d'attaque est joué au ralenti jusqu'au moment de l'impact
    const an = this.anims;
    const pick = (l) => l[Math.floor(Math.random() * l.length)];
    const name = {
      brawler: pick(an.punch), swarm: an.punch[0], punch: pick(an.bossPunch), charger: an.charge, charge: an.charge,
      shooter: an.shoot, jumper: an.leap, slam: an.slam, volley: an.shoot, summon: an.shoot, rings: an.slam, teleport: an.leap,
    }[move];
    if (name && this.char.isGltf) {
      const h = this.char.anim.play(name);
      this.char.anim.setSpeed(h, (h.ev.impact ? h.ev.impact[0] : 0.2) * 0.92 / windup);
      this.attack.anim = h;
    } else this.attack.animName = name;
    this.char.setExpression('attack', windup + 0.3);
    this.char.bounce(-1.5);
  }

  // Armé : télégraphe visible, verrouillage de la cible dans le dernier tiers
  _windup(dt, dist, toPlayer) {
    const a = this.attack;
    const prog = 1 - this.t / a.windup;
    this.alert.show(prog, !!this.attack?.danger);
    const p = this.game.player.position;
    const lockLate = prog < 0.7;
    if (lockLate) this.lockYaw = toPlayer;
    const pos = this.position;
    if (a.move === 'charger' || a.move === 'charge') {
      const len = this.A.chargeSpeed * this.A.chargeTime;
      (this.lane || this.zone).showLane(pos, lockLate ? this.facing : this.lockYaw, len, 1.2 * this.scale, prog);
    } else if (a.move === 'jumper') {
      if (lockLate) a.target = p.clone();
      this.zone.showCircle(a.target, this.A.aoe, prog);
    } else if (a.move === 'slam') {
      this.zone.showCircle(pos, this.A.aoe, prog);
    }
    // Petit tremblement d'armé
    this.char.body.position.x = Math.sin(prog * 60) * 0.02 * prog;
    if (this.t <= 0) this._release();
  }

  _release() {
    const a = this.attack;
    const g = this.game;
    this.alert.hide();
    this.char.body.position.x = 0;
    this.state = 'attack';
    this.facing = this.lockYaw ?? this.facing;
    // Fin de l'anticipation : le clip repart à pleine vitesse (ou démarre pour l'ancien rig)
    if (a.anim) this.char.anim.setSpeed(a.anim, a.anim.ev.speed || 1);
    else if (a.animName) this.char.anim.play(a.animName);
    const f = tmp.set(Math.sin(this.facing), 0, Math.cos(this.facing));
    a.hit = false;
    switch (a.move) {
      case 'brawler': case 'swarm': case 'punch':
        this.t = 0.22;
        this.velocity.x = f.x * this.A.lunge; this.velocity.z = f.z * this.A.lunge;
        break;
      case 'charger': case 'charge':
        this.t = this.A.chargeTime;
        this.chargeDir = f.clone();
        break;
      case 'shooter': {
        this.t = 0.25;
        const from = this.position.clone(); from.y += 1.2 * this.scale;
        const pp = g.player.position.clone(); pp.y += 0.8;
        // Visée avec un peu d'anticipation
        pp.addScaledVector(g.player.velocity, from.distanceTo(pp) / this.A.projSpeed * 0.5);
        g.projectiles.spawn({ from, dir: pp.sub(from), speed: this.A.projSpeed, gravity: 0, damage: this.A.damage * this.damageMult, team: 'enemy', color: this.variant.projColor || '#ff9fbf', radius: 0.2, life: 3, owner: this });
        this.zone.hide();
        break;
      }
      case 'jumper': {
        // Bond balistique vers la cible verrouillée
        const T = this.A.airTime;
        const to = a.target || g.player.position;
        this.velocity.set((to.x - this.position.x) / T, GRAVITY * T / 2, (to.z - this.position.z) / T);
        this.onGround = false;
        this.t = T + 0.3;
        this.char.bounce(6);
        break;
      }
      case 'volley': {
        // Salve de projectiles en éventail (renvoyables au contre)
        this.t = 0.45;
        const n = this.phase >= 3 ? 5 : 3;
        const from = this.position.clone(); from.y += 1.5 * this.scale;
        const to = g.player.position.clone(); to.y += 0.9;
        const base = to.sub(from);
        for (let i = 0; i < n; i++) {
          const d = base.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (i - (n - 1) / 2) * 0.22);
          g.projectiles.spawn({ from: from.clone(), dir: d, speed: 12, gravity: 0, damage: this.A.damage * 0.7 * this.damageMult, team: 'enemy', color: '#ff7a59', radius: 0.26, life: 3, owner: this });
        }
        break;
      }
      case 'summon': {
        // Invoque deux combattants rapides à ses côtés
        this.t = 0.6;
        const swarm = BESTIARY[g.world.gen.island.biome].find((v) => v.archetype === 'swarm');
        for (const side of [-1, 1]) {
          const p = this.position.clone();
          p.x += Math.cos(this.facing) * side * 2.5; p.z -= Math.sin(this.facing) * side * 2.5;
          const gh = g.world.groundHeight(p.x, p.z);
          if (gh > -Infinity) p.y = gh;
          g.addMob(new Mob(g, swarm, p, { level: this.level }));
        }
        g.hud.callout('RENFORTS !', '#ff8fb1');
        break;
      }
      case 'rings':
        // Trois cercles successifs sous les pieds du joueur
        this.t = 2.3;
        a.rings = [0, 1, 2].map((i) => ({ at: i * 0.5, pos: null, done: false }));
        a.ringT = 0;
        break;
      case 'teleport': {
        // Disparaît et réapparaît dans le dos du joueur, puis frappe aussitôt
        g.particles.burst(this.position.clone().setY(this.position.y + 1), { n: 20, color: '#3b3350', speed: 3, up: 2, size: 0.15, life: 0.5 });
        const pp = g.player.position, pf = g.player.facing;
        this.position.set(pp.x - Math.sin(pf) * 2, pp.y + 0.2, pp.z - Math.cos(pf) * 2);
        this.facing = Math.atan2(pp.x - this.position.x, pp.z - this.position.z);
        g.particles.burst(this.position.clone().setY(this.position.y + 1), { n: 20, color: '#3b3350', speed: 3, up: 2, size: 0.15, life: 0.5 });
        this.t = 0.05;
        this.forceNext = 'punch';
        this.quickWindup = 0.32;
        this.afterAttackCooldown = 0;
        break;
      }
      case 'slam':
        this.t = 1.0;
        this.velocity.y = 6;
        this.onGround = false;
        break;
    }
  }

  _attack(dt) {
    const a = this.attack;
    const g = this.game;
    const p = g.player;
    const f = tmp.set(Math.sin(this.facing), 0, Math.cos(this.facing));
    const hitPlayer = (dmg, radius, center) => {
      if (a.hit) return;
      if (p.alive && g.combat.querySphere(center, radius, this.team).includes(p)) {
        a.hit = true;
        g.combat.hit(p, { damage: dmg * this.damageMult, from: this.position, dir: f.clone(), source: this, kind: 'melee' });
      }
    };
    if (a.move === 'rings') {
      // Chaque cercle se pose sur le joueur, se remplit 0,7 s puis frappe
      a.ringT += dt;
      a.rings.forEach((r, i) => {
        const z = this.ringZones[i];
        if (a.ringT < r.at) return;
        if (!r.pos) r.pos = p.position.clone();
        const k = Math.min(1, (a.ringT - r.at) / 0.7);
        if (!r.done) z.showCircle(r.pos, 2.2, k);
        if (k >= 1 && !r.done) {
          r.done = true;
          z.hide();
          g.vfx.blast(r.pos, 2.2, '#ff7a59');
          const c = r.pos.clone(); c.y += 0.6;
          if (p.alive && g.combat.querySphere(c, 2.2, this.team).includes(p)) g.combat.hit(p, { damage: this.A.damage * 0.9 * this.damageMult, from: r.pos, source: this, kind: 'melee' });
        }
      });
      if (this.t <= 0) { this.ringZones.forEach((z) => z.hide()); this._endAttack(); }
      return;
    }
    switch (a.move) {
      case 'brawler': case 'swarm': case 'punch': {
        const c = this.position.clone().addScaledVector(f, (this.A.range * 0.6) * this.scale);
        c.y += 0.7 * this.scale;
        hitPlayer(this.A.damage, this.A.hitRadius * this.scale, c);
        break;
      }
      case 'charger': case 'charge': {
        this.velocity.x = this.chargeDir.x * this.A.chargeSpeed;
        this.velocity.z = this.chargeDir.z * this.A.chargeSpeed;
        const c = this.position.clone(); c.y += 0.7 * this.scale;
        hitPlayer(this.A.damage, 0.8 * this.scale, c);
        g.particles.burst(this.position, { n: 1, color: '#f3ead8', speed: 1, up: 1, size: 0.12, life: 0.3 });
        // Percute un mur : sonné un instant
        if (this.hitWall) { this._endAttack(); this.state = 'stagger'; this.t = 0.9; g.cam.shake(0.1); return; }
        break;
      }
      case 'jumper': case 'slam':
        if (this.onGround && this.velocity.y <= 0 && this.t < (a.move === 'slam' ? 0.9 : this.A.airTime)) {
          // Onde de choc à l'atterrissage
          const c = this.position.clone(); c.y += 0.5;
          hitPlayer(this.A.damage * (a.move === 'slam' ? 1.15 : 1), this.A.aoe, c);
          g.particles.burst(this.position, { n: 16, color: '#f3ead8', speed: 5, up: 2, size: 0.14, life: 0.5 });
          g.cam.shake(this.isBoss ? 0.35 : 0.15);
          this.char.bounce(-7);
          this._endAttack();
          return;
        }
        break;
    }
    if (a.move === 'charger' || a.move === 'charge') this.zone.hide(), this.lane?.hide();
    if (this.t <= 0) this._endAttack();
  }

  _endAttack() {
    this._cancelAttack();
    // Enchaînement forcé (téléportation → coup immédiat)
    if (this.forceNext) { this.state = 'chase'; this.cooldown = 0; return; }
    this.state = 'recover';
    this.t = this.A.recover;
    this.cooldown = this.A.recover;
  }

  _remove() {
    const g = this.game;
    g.particles.burst(this.position.clone().setY(this.position.y + 0.6 * this.scale), { n: this.isBoss ? 40 : 16, color: this.variant.outfit, speed: 4, up: 4, size: 0.14, life: 0.7 });
    g.scene.remove(this.root);
    this.zone.dispose(g.scene);
    this.ringZones?.forEach((z) => z.dispose(g.scene));
    this.lane?.dispose(g.scene);
    this.char.dispose();
    this.dizzy.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    this.removed = true;
  }
}
