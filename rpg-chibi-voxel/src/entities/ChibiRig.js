import * as THREE from 'three';
import { toon } from '../core/ToonMaterials.js';

/*
  Rig chibi-stickman réutilisable (joueur, PNJ, mobs humanoïdes).
  - Grosse tête sphérique ≈ 50 % de la hauteur, petit torse capsule, membres en traits fins.
  - Hiérarchie de pivots : root (pieds) > squash > tilt > hips > torso > neck > head
                                                         > shoulderL/R > elbow > hand
                                                 > hipL/R > knee > foot
  - Pose procédurale : chaque frame on calcule des angles cibles selon l'état, puis on les
    amortit (transitions naturelles entre marche, saut, nage, planeur...).
  Le rig regarde vers +Z.
*/
const INK = '#3b3350';
const inkMat = new THREE.MeshBasicMaterial({ color: INK });
const cyl = (r, len) => new THREE.CylinderGeometry(r, r, len, 6, 1);

// Segment de membre : pivot -> trait le long de -Y -> articulation enfant au bout
function segment(len, radius, mat = inkMat) {
  const pivot = new THREE.Group();
  const m = new THREE.Mesh(cyl(radius, len), mat);
  m.position.y = -len / 2;
  m.castShadow = true;
  const end = new THREE.Group();
  end.position.y = -len;
  pivot.add(m, end);
  return { pivot, end };
}

// Place un élément du visage à la surface de la tête (direction dir), orienté vers l'extérieur
function onHead(mesh, R, x, y, lift = 0.995) {
  const dir = new THREE.Vector3(x, y, Math.sqrt(Math.max(0, R * R - x * x - y * y))).normalize();
  mesh.position.copy(dir).multiplyScalar(R * lift);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
  return mesh;
}

export class ChibiRig {
  constructor(opts = {}) {
    const o = {
      skin: '#fff1e2', outfit: '#8fd3c7', shoes: '#6fb3a8', blush: '#ffb3c8',
      headR: 0.36, limb: 0.024, scarf: null, sprout: null, ...opts,
    };
    this.opts = o;
    this.root = new THREE.Group();
    this.squash = new THREE.Group(); // échelle squash & stretch, ancrée aux pieds
    this.tilt = new THREE.Group(); // inclinaison globale (nage), pivot au centre du corps
    this.tilt.position.y = 0.6;
    this.hips = new THREE.Group();
    this.hips.position.y = 0.42 - 0.6;
    this.root.add(this.squash);
    this.squash.add(this.tilt);
    this.tilt.add(this.hips);

    // Torse
    this.torso = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.12, 4, 12), toon(o.outfit));
    body.position.y = 0.16;
    body.castShadow = true;
    this.torso.add(body);
    this.hips.add(this.torso);

    // Tête
    this.neck = new THREE.Group();
    this.neck.position.y = 0.3;
    this.torso.add(this.neck);
    this.head = new THREE.Group();
    this.head.position.y = o.headR * 0.86;
    this.neck.add(this.head);
    const R = o.headR;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(R, 28, 20), toon(o.skin));
    skull.castShadow = true;
    this.head.add(skull);
    this._buildFace(R, o);

    // Accessoires optionnels
    if (o.scarf) this._buildScarf(o.scarf);
    if (o.sprout) this._buildSprout(R, o.sprout);

    // Bras
    const armLen = 0.16;
    this.arms = [-1, 1].map((side) => {
      const sh = segment(armLen, o.limb);
      sh.pivot.position.set(side * 0.12, 0.25, 0);
      const el = segment(armLen, o.limb);
      sh.end.add(el.pivot);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), toon(o.skin));
      hand.castShadow = true;
      el.end.add(hand);
      this.torso.add(sh.pivot);
      return { side, shoulder: sh.pivot, elbow: el.pivot, hand: el.end };
    });
    this.handR = this.arms[0].hand; // point d'attache des armes (côté -X = droite du perso)
    this.handL = this.arms[1].hand;

    // Jambes
    const legLen = 0.195;
    this.legs = [-1, 1].map((side) => {
      const hp = segment(legLen, o.limb);
      hp.pivot.position.set(side * 0.065, 0, 0);
      const kn = segment(legLen, o.limb);
      hp.end.add(kn.pivot);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), toon(o.shoes));
      foot.scale.set(0.9, 0.6, 1.3);
      foot.position.set(0, 0.0, 0.03);
      foot.castShadow = true;
      kn.end.add(foot);
      this.hips.add(hp.pivot);
      return { side, hip: hp.pivot, knee: kn.pivot };
    });

    // État d'animation
    this.phase = 0;
    this.time = 0;
    this.sq = 1; this.sqV = 0; // ressort squash & stretch
    this.blinkT = 2 + Math.random() * 3;
    this.expr = 'neutral'; this.exprT = 0;
    this.action = null; this.actionT = 0;
    this.blend = { air: 0, glide: 0, swim: 0, guard: 0 };
    this.root.traverse((m) => { if (m.isMesh) m.userData.rig = this; });
  }

  // ---------- Visage ----------
  _buildFace(R, o) {
    const f = (this.face = {});
    const eyeG = new THREE.SphereGeometry(0.042, 10, 8);
    f.eyes = [-1, 1].map((s) => {
      const e = onHead(new THREE.Mesh(eyeG, inkMat), R, s * 0.13, 0.03);
      e.scale.z = 0.4;
      this.head.add(e);
      return e;
    });
    // Yeux « > < » (dégât)
    f.hurtEyes = [-1, 1].map((s) => {
      const g = new THREE.Group();
      for (const a of [0.6, -0.6]) {
        const l = new THREE.Mesh(cyl(0.012, 0.075), inkMat);
        l.rotation.z = Math.PI / 2 + a * s;
        l.position.x = s * 0.02;
        l.position.y = a * 0.02;
        g.add(l);
      }
      onHead(g, R, s * 0.13, 0.03, 1.0);
      g.visible = false;
      this.head.add(g);
      return g;
    });
    // Sourcils (colère, visibles en attaque)
    f.brows = [-1, 1].map((s) => {
      const b = onHead(new THREE.Mesh(cyl(0.012, 0.08), inkMat), R, s * 0.13, 0.12, 1.0);
      b.rotateZ(Math.PI / 2 - s * 0.45);
      b.visible = false;
      this.head.add(b);
      return b;
    });
    // Bouches : trait, sourire, « o »
    f.mouthLine = onHead(new THREE.Mesh(cyl(0.011, 0.07), inkMat), R, 0, -0.1);
    f.mouthLine.rotateZ(Math.PI / 2);
    f.mouthSmile = onHead(new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.011, 6, 12, Math.PI), inkMat), R, 0, -0.09);
    f.mouthSmile.rotateZ(Math.PI);
    f.mouthO = onHead(new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), inkMat), R, 0, -0.11);
    f.mouthO.scale.set(1, 1.2, 0.35);
    this.head.add(f.mouthLine, f.mouthSmile, f.mouthO);
    // Joues roses
    for (const s of [-1, 1]) {
      const c = onHead(new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), toon(o.blush)), R, s * 0.21, -0.06, 0.975);
      c.scale.z = 0.3;
      this.head.add(c);
    }
    this._applyExpression();
  }

  // neutral | happy | attack | hurt | surprised
  setExpression(name, duration = 0) {
    this.expr = name;
    this.exprT = duration;
    this._applyExpression();
  }
  _applyExpression() {
    const f = this.face, e = this.expr;
    const hurt = e === 'hurt';
    f.eyes.forEach((m) => { m.visible = !hurt; m.scale.y = e === 'attack' ? 0.55 : e === 'surprised' ? 1.3 : 1; });
    f.hurtEyes.forEach((m) => { m.visible = hurt; });
    f.brows.forEach((m) => { m.visible = e === 'attack'; });
    f.mouthLine.visible = e === 'neutral';
    f.mouthSmile.visible = e === 'happy';
    f.mouthO.visible = e === 'attack' || hurt || e === 'surprised';
  }

  // ---------- Accessoires ----------
  _buildScarf(color) {
    const mat = toon(color);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.035, 8, 16), mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.3;
    ring.castShadow = true;
    this.torso.add(ring);
    // Pan d'écharpe qui flotte derrière (2 segments)
    this.scarf = new THREE.Group();
    this.scarf.position.set(0.04, 0.29, -0.1);
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 0.04), mat);
    a.position.y = -0.08;
    this.scarf2 = new THREE.Group();
    this.scarf2.position.y = -0.13;
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.04), mat);
    b.position.y = -0.07;
    this.scarf2.add(b);
    this.scarf.add(a, this.scarf2);
    this.torso.add(this.scarf);
  }
  _buildSprout(R, color) {
    // Petite pousse sur le crâne (signe distinctif du héros)
    this.sprout = new THREE.Group();
    this.sprout.position.y = R * 0.97;
    const stem = new THREE.Mesh(cyl(0.012, 0.12), inkMat);
    stem.position.y = 0.06;
    this.sprout.add(stem);
    for (const s of [-1, 1]) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), toon(color));
      leaf.scale.set(1.3, 0.45, 0.8);
      leaf.position.set(s * 0.05, 0.12, 0);
      leaf.rotation.z = s * 0.5;
      leaf.castShadow = true;
      this.sprout.add(leaf);
    }
    this.head.add(this.sprout);
  }

  // ---------- Actions ----------
  // Actions : slash1 | slash2 | slam | throw | roll | hurt (voir ACTIONS)
  play(action) {
    this.action = action;
    this.actionT = 0;
    const e = ACTIONS[action]?.expr;
    if (e) this.setExpression(e, ACTIONS[action].duration + 0.15);
  }

  // Impulsion de squash & stretch (>1 étire, <1 écrase)
  bounce(amount) { this.sqV += amount; }

  /*
    s = { speed, run (0..1), grounded, vy, mode: 'ground'|'air'|'glide'|'swim' }
  */
  update(dt, s) {
    this.time += dt;
    const t = this.time;
    const k = 1 - Math.exp(-dt * 16); // amortissement des poses
    const lerp = (obj, prop, target, kk = k) => { obj[prop] += (target - obj[prop]) * kk; };

    // Mélange des modes
    const bl = this.blend;
    const kb = 1 - Math.exp(-dt * 10);
    bl.air += ((s.mode === 'air' ? 1 : 0) - bl.air) * kb;
    bl.glide += ((s.mode === 'glide' ? 1 : 0) - bl.glide) * kb;
    bl.swim += ((s.mode === 'swim' ? 1 : 0) - bl.swim) * kb;
    bl.guard += ((s.guard ? 1 : 0) - bl.guard) * (1 - Math.exp(-dt * 25));
    const ground = Math.max(0, 1 - bl.air - bl.glide - bl.swim);

    const walk = Math.min(1, s.speed / 3.5) * (s.grounded ? 1 : 0);
    const run = s.run * walk;
    if (s.grounded) this.phase += dt * (3 + s.speed * 1.9);
    const ph = this.phase;
    const swing = Math.sin(ph) * (0.6 + 0.35 * run) * walk;
    const breathe = Math.sin(t * 2.4);

    // Cibles par défaut : pose au sol (idle / marche / course)
    const T = {
      hipL: -swing, hipR: swing,
      kneeL: (0.15 + 1.0 * run) * walk * Math.max(0, Math.cos(ph)) + 0.05,
      kneeR: (0.15 + 1.0 * run) * walk * Math.max(0, -Math.cos(ph)) + 0.05,
      shL: swing * 0.9, shR: -swing * 0.9,
      shZ: 0.18 + 0.1 * (1 - walk), elbow: -0.25 - 1.0 * run - 0.1 * breathe * (1 - walk),
      torsoX: 0.06 * walk + 0.2 * run, torsoY: Math.sin(ph) * 0.12 * walk,
      neckX: Math.sin(ph * 2) * 0.05 * walk - 0.06 * run, neckZ: Math.sin(t * 0.9) * 0.06 * (1 - walk),
      tiltX: 0, bobY: Math.abs(Math.sin(ph)) * 0.05 * walk,
    };

    // Saut / chute : jambes repliées, bras levés selon vy
    if (bl.air > 0.01) {
      const up = THREE.MathUtils.clamp(s.vy / 8, -1, 1);
      mix(T, {
        hipL: -0.7, hipR: -0.2, kneeL: 1.2, kneeR: 0.5,
        shL: -1.6 - up * 0.8, shR: -1.2 - up * 0.8, shZ: 0.6, elbow: -0.5,
        torsoX: 0.1, torsoY: 0, neckX: -0.1 * up, neckZ: 0, tiltX: 0, bobY: 0,
      }, bl.air);
    }
    // Planeur : bras tendus vers le haut, jambes qui pendent et se balancent
    if (bl.glide > 0.01) {
      const sw = Math.sin(t * 3) * 0.25;
      mix(T, {
        hipL: sw, hipR: -sw, kneeL: 0.25, kneeR: 0.25,
        shL: -2.9, shR: -2.9, shZ: 0.35, elbow: -0.15,
        torsoX: -0.1, torsoY: 0, neckX: 0.15, neckZ: Math.sin(t * 1.7) * 0.08, tiltX: 0.15, bobY: 0,
      }, bl.glide);
    }
    // Nage : corps allongé, brasse avec les bras, battements de jambes
    if (bl.swim > 0.01) {
      const st = t * (s.speed > 0.5 ? 5 : 2.5);
      mix(T, {
        hipL: Math.sin(st * 1.6) * 0.45, hipR: -Math.sin(st * 1.6) * 0.45, kneeL: 0.3, kneeR: 0.3,
        shL: -1.7 + Math.sin(st) * 0.7, shR: -1.7 + Math.sin(st) * 0.7, shZ: 0.7 + Math.cos(st) * 0.5, elbow: -0.6,
        torsoX: 0, torsoY: 0, neckX: -0.95 * Math.min(1, 0.3 + s.speed / 3), neckZ: 0,
        tiltX: 1.05 * Math.min(1, 0.3 + s.speed / 3), bobY: Math.sin(t * 2) * 0.03,
      }, bl.swim);
    }

    // Garde : avant-bras croisés devant le visage, buste un peu en arrière
    if (bl.guard > 0.01) {
      mix(T, { shL: -1.5, shR: -1.5, shZ: -0.35, elbow: -1.9, torsoX: -0.05, torsoY: 0, neckX: 0.15 }, bl.guard);
      T.shRz = 0.35 * bl.guard + (-T.shZ) * (1 - bl.guard);
    }
    // Étourdi (garde brisée) : bras ballants, tête qui tourne
    if (s.stunned) mix(T, { shL: 0.2, shR: 0.2, shZ: 0.5, elbow: 0, torsoX: -0.2, neckZ: Math.sin(t * 9) * 0.3 }, 1);

    // Action superposée : animation par images-clés (voir ACTIONS en bas du fichier)
    let rollAngle = null;
    if (this.action) {
      this.actionT += dt;
      const A = ACTIONS[this.action];
      if (!A || this.actionT >= A.duration) this.action = null;
      else {
        sampleKeys(A.keys, this.actionT, T);
        if (this.action === 'roll') rollAngle = (this.actionT / A.duration) * Math.PI * 2;
      }
    }

    // Application amortie
    const [L, Rr] = [this.legs[1], this.legs[0]];
    lerp(L.hip.rotation, 'x', T.hipL); lerp(Rr.hip.rotation, 'x', T.hipR);
    lerp(L.knee.rotation, 'x', T.kneeL); lerp(Rr.knee.rotation, 'x', T.kneeR);
    const [AL, AR] = [this.arms[1], this.arms[0]];
    const fast = this.action ? 1 - Math.exp(-dt * 40) : k;
    lerp(AL.shoulder.rotation, 'x', T.shL); lerp(AR.shoulder.rotation, 'x', T.shR, fast);
    lerp(AL.shoulder.rotation, 'z', T.shZ); lerp(AR.shoulder.rotation, 'z', T.shRz ?? -T.shZ, fast);
    lerp(AL.elbow.rotation, 'x', T.elbow); lerp(AR.elbow.rotation, 'x', T.elbowR ?? T.elbow, fast);
    lerp(this.torso.rotation, 'x', T.torsoX); lerp(this.torso.rotation, 'y', T.torsoY, fast);
    lerp(this.neck.rotation, 'x', T.neckX); lerp(this.neck.rotation, 'z', T.neckZ);
    // Roulade : rotation complète imposée (pas d'amortissement)
    if (rollAngle !== null) this.tilt.rotation.x = rollAngle;
    else {
      if (this.tilt.rotation.x > Math.PI) this.tilt.rotation.x -= Math.PI * 2;
      lerp(this.tilt.rotation, 'x', T.tiltX, 1 - Math.exp(-dt * 6));
    }
    lerp(this.hips.position, 'y', 0.42 - 0.6 + T.bobY);
    this.torso.scale.y = 1 + 0.03 * breathe * ground * (1 - walk);

    // Rebond de tête : la tête « traîne » un peu derrière le corps
    this.head.position.y = this.opts.headR * 0.86 + Math.sin(ph * 2 + 0.6) * 0.02 * walk;

    // Écharpe et pousse : réagissent à la vitesse
    if (this.scarf) {
      const wind = Math.min(1, (s.speed + Math.abs(s.vy) * 0.5) / 7);
      this.scarf.rotation.x = 0.25 + wind * 1.1 + Math.sin(t * 12) * 0.12 * wind;
      this.scarf2.rotation.x = 0.2 * wind + Math.sin(t * 12 + 1) * 0.2 * wind;
    }
    if (this.sprout) {
      this.sprout.rotation.x = -0.15 * walk - THREE.MathUtils.clamp(s.vy * 0.04, -0.4, 0.4);
      this.sprout.rotation.z = Math.sin(t * 2.2) * 0.12;
    }

    // Ressort squash & stretch (volume conservé : xz = 1/sqrt(y))
    this.sqV += (1 - this.sq) * 180 * dt;
    this.sqV *= Math.exp(-dt * 12);
    this.sq = THREE.MathUtils.clamp(this.sq + this.sqV * dt, 0.6, 1.45);
    const xz = 1 / Math.sqrt(this.sq);
    this.squash.scale.set(xz, this.sq, xz);

    // Clignement + expressions temporaires
    if (this.exprT > 0) {
      this.exprT -= dt;
      if (this.exprT <= 0) this.setExpression(s.mode === 'glide' ? 'happy' : 'neutral');
    }
    this.blinkT -= dt;
    if (this.expr !== 'hurt') {
      const closing = this.blinkT < 0.12;
      for (const e of this.face.eyes) e.scale.y = closing ? 0.12 : this.expr === 'attack' ? 0.55 : this.expr === 'surprised' ? 1.3 : 1;
      if (this.blinkT < 0) this.blinkT = 2 + Math.random() * 4;
    }
  }
}

// Mélange en place des angles de B dans A selon w
function mix(A, B, w) {
  for (const key in B) A[key] += (B[key] - A[key]) * w;
}

/*
  Images-clés des actions : [temps, { angles cibles }]. Interpolation lissée entre clés ;
  avant la 1re / après la dernière clé, la pose de locomotion reprend la main.
  shR / shRz / elbowR = bras droit (porte l'arme), torsoY = rotation du buste.
*/
const ACTIONS = {
  slash1: { duration: 0.34, expr: 'attack', keys: [
    [0.0, { shR: -0.6, shRz: -0.4, torsoY: 0.2 }],
    [0.1, { shR: -1.4, shRz: -1.3, torsoY: 0.8, elbowR: -0.5 }],
    [0.2, { shR: -1.5, shRz: 0.4, torsoY: -0.8, elbowR: -0.05 }],
    [0.34, { shR: -0.8, shRz: 0.0, torsoY: -0.4, elbowR: -0.3 }],
  ] },
  slash2: { duration: 0.34, expr: 'attack', keys: [
    [0.0, { shR: -0.8, shRz: 0.2, torsoY: -0.4 }],
    [0.1, { shR: -1.5, shRz: 0.5, torsoY: -0.9, elbowR: -0.6 }],
    [0.2, { shR: -1.4, shRz: -1.3, torsoY: 0.8, elbowR: -0.05 }],
    [0.34, { shR: -0.7, shRz: -0.6, torsoY: 0.3, elbowR: -0.3 }],
  ] },
  slam: { duration: 0.5, expr: 'attack', keys: [
    [0.0, { shR: -1.0, shRz: -0.2, torsoX: 0 }],
    [0.17, { shR: -3.0, shRz: -0.1, torsoX: -0.3, elbowR: -0.3, neckX: -0.2 }],
    [0.28, { shR: -0.6, shRz: -0.1, torsoX: 0.5, elbowR: 0, neckX: 0.15 }],
    [0.5, { shR: -0.6, shRz: -0.2, torsoX: 0.25, elbowR: -0.2 }],
  ] },
  throw: { duration: 0.3, expr: 'attack', keys: [
    [0.0, { shR: -1.0, torsoY: 0.2 }],
    [0.09, { shR: -2.7, shRz: -0.3, torsoY: 0.5, elbowR: -0.8 }],
    [0.17, { shR: -1.2, shRz: -0.1, torsoY: -0.4, elbowR: 0 }],
    [0.3, { shR: -0.6, torsoY: -0.1 }],
  ] },
  roll: { duration: 0.42, expr: 'surprised', keys: [
    [0.0, { hipL: -1.3, hipR: -1.3, kneeL: 2.0, kneeR: 2.0, shL: -1.0, shR: -1.0, shZ: 0.3, elbow: -1.6, neckX: 0.4 }],
    [0.42, { hipL: -1.3, hipR: -1.3, kneeL: 2.0, kneeR: 2.0, shL: -1.0, shR: -1.0, shZ: 0.3, elbow: -1.6, neckX: 0.4 }],
  ] },
  counter: { duration: 0.42, expr: 'attack', keys: [
    [0.0, { shR: -1.2, shRz: -0.8, torsoY: 0.6, torsoX: 0.2 }],
    [0.08, { shR: -1.6, shRz: -1.0, torsoY: 0.9, torsoX: 0.35, elbowR: -0.2 }],
    [0.2, { shR: -1.55, shRz: 0.6, torsoY: -1.0, torsoX: 0.35, elbowR: 0 }],
    [0.42, { shR: -0.8, shRz: 0.1, torsoY: -0.4, torsoX: 0.1 }],
  ] },
  hurt: { duration: 0.35, expr: 'hurt', keys: [
    [0.0, { torsoX: -0.4, neckX: -0.3, shZ: 0.9 }],
    [0.35, { torsoX: -0.1, neckX: -0.1, shZ: 0.4 }],
  ] },
};

function sampleKeys(keys, t, T) {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [t0, a] = keys[i], [t1, b] = keys[Math.min(i + 1, keys.length - 1)];
  let u = t1 > t0 ? THREE.MathUtils.clamp((t - t0) / (t1 - t0), 0, 1) : 1;
  u = u * u * (3 - 2 * u);
  for (const k in b) T[k] = (a[k] ?? b[k]) + (b[k] - (a[k] ?? b[k])) * u;
}
