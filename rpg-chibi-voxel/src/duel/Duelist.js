import * as THREE from 'three';
import { Mob } from '../entities/Mob.js';
import { Posture } from './Posture.js';
import { Vitals } from '../systems/Vitals.js';
import { buildWeaponModel } from '../entities/Weapons.js';

/*
  Duelliste : adversaire 1v1 bâti sur Mob (physique, réactions, états), avec :
  - IA d'espacement : tourne autour du joueur à sa distance de garde, entre pour attaquer ;
  - enchaînements de coups (anims), feintes, coups imparables (« ! » rouge) et projectiles de ki ;
  - garde et contre de ses propres mains ; posture (brisée = exécution possible) ;
  - phases pour le champion (changement d'arme, nouveaux coups).
*/
export class Duelist extends Mob {
  constructor(game, def, pos, { level = 1 } = {}) {
    const variant = { ...def, archetype: def.boss ? 'boss' : 'brawler', model: 'gltf', outfit: def.colors.M_Main };
    super(game, variant, pos, { level, boss: !!def.boss, scale: def.scale || 1 });
    this.duelist = def;
    this.name = def.name;
    this.title = def.title;
    this.kind = 'duelist';
    const lv = 1 + (level - 1) * 0.3;
    this.vitals = new Vitals({ hp: Math.round(def.hp * lv) });
    this.posture = new Posture(Math.round(def.posture * (1 + (level - 1) * 0.15)));
    this.damageMult = 1 + (level - 1) * 0.15;
    Object.assign(this.A, { speed: def.speed, windup: 0.55, recover: 0.5, poise: def.boss ? 60 : 25, superArmor: false });
    this.moves = def.moves;
    this.phase = 0;
    this.guardT = 0;
    this.blocked = 0;
    this.strafeDir = Math.random() < 0.5 ? 1 : -1;
    this.strafeT = 1 + Math.random() * 2;
    this.cooldown = 1.2;
    this.weaponModel = {};
    this._mountWeapon(def.weapon);
  }

  _mountWeapon(model) {
    for (const m of [this.weaponModel.right, this.weaponModel.left]) m?.parent?.remove(m);
    this.weaponModel = buildWeaponModel(model);
    const { right, left, onHands, socket } = this.weaponModel;
    if (right) this.char.socket(socket || (onHands ? 'hand_r' : 'weapon_r')).add(right);
    if (left) this.char.socket(onHands ? 'hand_l' : 'weapon_l').add(left);
  }

  // ---------- IA d'espacement ----------
  duelAI(dt, dist, toPlayer) {
    const d = this.duelist, p = this.game.player;
    this.strafeT -= dt;
    if (this.strafeT <= 0) { this.strafeDir *= -1; this.strafeT = 1.2 + Math.random() * 2.2; }
    // Le joueur attaque de près : tentative de recul (esquive) selon le tempérament
    if (p.attack && dist < 2.4 && Math.random() < dt * (1 - d.aggression) * 1.5) {
      this.velocity.x -= Math.sin(toPlayer) * 6; this.velocity.z -= Math.cos(toPlayer) * 6;
    }
    // Prêt à frapper : entre dans la distance du coup choisi
    if (this.cooldown <= 0 && p.alive) {
      if (!this.nextMove) this.nextMove = this._pickMove(dist);
      const mv = this.nextMove;
      if (dist <= mv.range) { this._beginDuelMove(mv); this.nextMove = null; return [0, toPlayer]; }
      return [1, toPlayer];
    }
    // Sinon : tourne autour à distance de garde
    if (dist > d.range + 0.8) return [1, toPlayer];
    if (dist < d.range - 0.8) return [0.7, toPlayer + Math.PI];
    return [0.55, toPlayer + (Math.PI / 2) * this.strafeDir];
  }

  _pickMove(dist) {
    const list = this.moves;
    const total = list.reduce((s, m) => s + m.weight * (m.projectile && dist < 3 ? 0.3 : 1), 0);
    let x = Math.random() * total;
    for (const m of list) { x -= m.weight * (m.projectile && dist < 3 ? 0.3 : 1); if (x <= 0) return m; }
    return list[0];
  }

  // ---------- Attaques ----------
  _beginDuelMove(mv, step = 0, quick = false) {
    this.state = 'windup';
    const feint = mv.type === 'feint' && step === 0 && !this.feinted;
    const windup = quick ? 0.24 : mv.windup * (this.phaseSpeed || 1);
    this.attack = { move: 'duel', mv, step, windup, danger: mv.type === 'unblockable', feint };
    this.t = windup;
    const name = mv.anims[step];
    const h = this.char.anim.play(name);
    // Anticipation : clip au ralenti jusqu'à l'impact
    this.char.anim.setSpeed(h, (h.ev.impact ? h.ev.impact[0] : 0.2) * 0.92 / windup);
    this.attack.anim = h;
    if (mv.type === 'unblockable' && step === 0) {
      this.game.audio?.sfx.roar();
      this.dangerTint = '#ff1e3c';
    }
  }

  _release() {
    const a = this.attack;
    if (a?.move !== 'duel') return super._release();
    this.alert.hide();
    // Feinte : l'armé est annulé, puis vraie attaque rapide
    if (a.feint) {
      this.feinted = true;
      this.char.anim.stop();
      this.state = 'chase';
      this.cooldown = 0;
      this.nextMove = a.mv;
      this.quickNext = true;
      this.game.hud.callout('FEINTE !', '#d3b5ff');
      return;
    }
    this.feinted = false;
    this.state = 'attack';
    this.facing = this.lockYaw ?? this.facing;
    this.char.anim.setSpeed(a.anim, a.anim.ev.speed || 1);
    a.hit = false;
    this.t = 0.24;
    const f = new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing));
    if (a.mv.projectile) {
      // Onde de ki (une ou plusieurs en éventail), renvoyable au contre
      const g = this.game, pr = a.mv.projectile, n = pr.count || 1;
      const from = this.position.clone(); from.y += 1.3 * this.scale;
      const to = g.player.position.clone(); to.y += 1;
      for (let i = 0; i < n; i++) {
        const d = to.clone().sub(from).applyAxisAngle(new THREE.Vector3(0, 1, 0), (i - (n - 1) / 2) * 0.2);
        g.projectiles.spawn({ from: from.clone(), dir: d, speed: pr.speed, gravity: 0, damage: a.mv.damage * this.damageMult, team: 'enemy', color: pr.color, radius: 0.28, life: 3, owner: this });
      }
      a.hit = true;
    } else {
      this.velocity.x = f.x * a.mv.lunge; this.velocity.z = f.z * a.mv.lunge;
    }
  }

  _attack(dt) {
    const a = this.attack;
    if (a?.move !== 'duel') return super._attack(dt);
    const g = this.game, p = g.player;
    if (!a.hit) {
      const f = new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing));
      const c = this.position.clone().addScaledVector(f, Math.min(a.mv.range, 2.6) * 0.55 * this.scale);
      c.y += 0.9 * this.scale;
      if (p.alive && g.combat.querySphere(c, 1.0 * this.scale, this.team).includes(p)) {
        a.hit = true;
        g.combat.hit(p, { damage: a.mv.damage * this.damageMult, from: this.position, dir: f, source: this, kind: 'melee', unblockable: a.danger, heavy: a.danger });
      }
    }
    if (this.t <= 0) {
      // Enchaînement : coup suivant de la série, armé court
      if (a.step + 1 < a.mv.anims.length && this.state === 'attack') return this._beginDuelMove(a.mv, a.step + 1, true);
      this._endAttack();
      this.cooldown = (1 - this.duelist.aggression) * 1.6 + 0.35;
      if (this.quickNext) this.quickNext = false;
      this.dangerTint = null;
    }
  }

  _cancelAttack() {
    super._cancelAttack();
    this.dangerTint = null;
  }

  // ---------- Défense ----------
  // Garde / contre du duelliste face aux coups du joueur
  tryGuard(info) {
    if (info.kind === 'status' || info.kind === 'relic' || this.posture.broken > 0) return null;
    if (!['chase', 'recover'].includes(this.state)) return null;
    const d = this.duelist;
    // Coups lourds et finishers passent plus souvent la garde
    const k = info.finisher || info.heavy ? 0.5 : 1;
    const r = Math.random();
    if (r < d.parryChance * k) {
      this.char.anim.play('duelGuard');
      this.game.hud.callout(`${this.name} CONTRE !`, '#ff8fb1');
      this.game.audio?.sfx.parry();
      this.cooldown = Math.min(this.cooldown, 0.15); // riposte immédiate
      return 'parry';
    }
    if (r < (d.parryChance + d.blockChance) * k) {
      this.guardT = 0.5;
      this.blocked++;
      this.game.audio?.sfx.block();
      // Après plusieurs blocages, il contre-attaque
      if (this.blocked >= 3) { this.blocked = 0; this.cooldown = 0; }
      return 'block';
    }
    return null;
  }

  // Le joueur a été contré : le duelliste vacille (pas de dizzy long)
  stagger(duration) { super.stagger(duration); }

  onPostureBreak() {
    this._cancelAttack();
    this.posture.broken = 2.6;
    this.state = 'stagger';
    this.t = 2.6;
    this.char.anim.play('hitHeavy');
    this.game.hud.callout('GARDE BRISÉE !', '#ffd25e');
    this.game.slowmo(0.4, 0.4);
    this.game.audio?.sfx.finisher();
  }

  onHit(info) {
    if (info.execution) {
      this.posture.reset();
      this.state = 'launched';
      this._cancelAttack();
      this.velocity.set(info.dir.x * 8, 7, info.dir.z * 8);
      this.onGround = false;
      this.char.anim.play('knockdown');
      this.flash = 1;
      if (!this.alive) this._die(info);
      return;
    }
    // Brisé : encaisse sans réagir (fenêtre d'exécution)
    if (this.posture.broken > 0 && this.alive) { this.flash = 1; return; }
    super.onHit(info);
  }

  update(dt) {
    this.posture.update(dt, this.vitals.hp / this.vitals.maxHp);
    if (this.posture.broken > 0) { this.posture.broken -= dt; if (this.posture.broken <= 0) { this.posture.reset(); if (this.state === 'stagger') this.state = 'chase'; } }
    if (this.guardT > 0) this.guardT -= dt;
    this._checkDuelPhase();
    if (this.quickNext && this.state === 'chase' && this.nextMove && this.cooldown <= 0) {
      const dist = Math.hypot(this.game.player.position.x - this.position.x, this.game.player.position.z - this.position.z);
      if (dist <= this.nextMove.range + 1) { const mv = this.nextMove; this.nextMove = null; this._beginDuelMove(mv, 0, true); this.attack.feint = false; }
    }
    super.update(dt);
    // Garde visible pendant un blocage
    if (this.guardT > 0 && this.state !== 'attack' && this.state !== 'windup') this.char.anim.loco.guard = true;
  }

  // Champion : changement de phase (arme, coups, teinte)
  _checkDuelPhase() {
    const ph = this.duelist.phases;
    if (!ph || this.phase >= ph.length || !this.alive) return;
    const next = ph[this.phase];
    if (this.vitals.hp / this.vitals.maxHp > next.at) return;
    this.phase++;
    this._cancelAttack();
    this.moves = next.moves;
    this.phaseSpeed = 1 - this.phase * 0.12;
    if (next.weapon) this._mountWeapon(next.weapon);
    this.posture.reset();
    this.state = 'phaseShift';
    this.t = 1.5;
    this.invuln = 1.5;
    this.shockDone = false;
    this.final = true; // réutilise la transition de phase (onde de choc) de Mob
    this.phaseTintColor = next.tint;
    const g = this.game;
    g.hud.callout(next.callout, next.tint);
    g.slowmo(0.35, 0.6);
    g.hud.speedBurst(0.6);
    g.audio?.sfx.roar();
    this.char.anim.play('charge');
  }
  _checkPhase() {} // les phases de Mob (boss final de l'île) ne s'appliquent pas
}
