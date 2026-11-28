import * as THREE from 'three';
import { Waves } from './Waves.js';
import { rollRewards } from '../data/rewards.js';
import { rng } from '../world/noise.js';

/*
  Déroulé d'une run (≈ 10-15 min) :
    travel  → une balise lumineuse guide vers l'arène suivante
    fight   → barrière autour de l'arène, vagues de la zone
    reward  → choix de 3 récompenses entre chaque vague (jeu en pause)
    puis zone suivante ; mini-boss à mi-parcours, boss final dans la grande arène.
  Fin : victoire (menace +1 pour la run suivante) ou défaite → écran de bilan.
*/

export class Run {
  constructor(game) {
    this.game = game;
    const isl = game.world.gen.island;
    this.threat = game.save?.threat || 0;
    this.rand = rng(game.world.seed * 13 + 7);
    this.state = 'travel';
    this.zoneI = 0;
    this.waveNumber = 0;
    this.stats = { time: 0, kills: 0, dealt: 0, taken: 0, rewards: [], wavesCleared: 0 };
    this.zones = this._planZones(isl.arenas);
    this.totalWaves = this.zones.reduce((s, z) => s + z.count, 0);
    this.timer = 0;
    this._buildBeacon();
    this._buildBarrier();
    this._setTarget();
    game.hud.callout('EN ROUTE !', '#bdeed3');
  }

  // Ordre des arènes : plus proche voisin depuis le départ, arène du boss en dernier
  _planZones(arenas) {
    const start = arenas[0];
    const rest = arenas.filter((a) => a.kind === 'arena');
    const boss = arenas.find((a) => a.kind === 'boss');
    const order = [];
    let cur = start;
    while (rest.length) {
      rest.sort((a, b) => Math.hypot(a.x - cur.x, a.z - cur.z) - Math.hypot(b.x - cur.x, b.z - cur.z));
      cur = rest.shift();
      order.push(cur);
    }
    // count = vagues dans la zone, budget = points de mobs de la 1re vague
    const plan = [
      { count: 1, budget: 4 },
      { count: 2, budget: 5 },
      { count: 2, budget: 6, boss: 'mini' },
      { count: 2, budget: 8 },
    ];
    const zones = order.map((arena, i) => ({ arena, ...plan[i], level: 1 + i * 0.5 + this.threat * 0.6 }));
    zones.push({ arena: boss, count: 1, budget: 6, boss: 'final', level: 1 + 4 * 0.5 + this.threat * 0.6 });
    return zones;
  }

  get zone() { return this.zones[this.zoneI]; }

  // ---------- Visuels : balise et barrière ----------
  _buildBeacon() {
    const g = new THREE.Group();
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 1.4, 40, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: '#fff1c9', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    col.position.y = 20;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.6), new THREE.MeshBasicMaterial({ color: '#ffd25e' }));
    gem.position.y = 3.2;
    g.add(col, gem);
    this.beacon = g;
    this.gem = gem;
    this.game.scene.add(g);
  }
  _buildBarrier() {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 1, 48, 1, true),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color('#ff9fbf') } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        // Rideau de losanges qui défilent, plus opaque en bas
        fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
          void main(){
            vec2 p = vec2(vUv.x * 96.0, vUv.y * 8.0 - uTime);
            float d = abs(fract(p.x) - 0.5) + abs(fract(p.y) - 0.5);
            float a = (smoothstep(0.42, 0.5, d) * 0.5 + 0.15) * (1.0 - vUv.y);
            gl_FragColor = vec4(uColor, a);
          }`,
      }),
    );
    m.visible = false;
    m.renderOrder = 4;
    this.barrier = m;
    this.game.scene.add(m);
  }

  _setTarget() {
    const a = this.zone.arena;
    this.beacon.position.set(a.x + 0.5, a.level + 1, a.z + 0.5);
    this.beacon.visible = true;
  }

  // ---------- Déroulé ----------
  _beginFight() {
    const z = this.zone;
    this.state = 'fight';
    this.beacon.visible = false;
    const a = z.arena;
    this.barrierR = a.r + 4;
    this.barrier.position.set(a.x + 0.5, a.level + 2, a.z + 0.5);
    this.barrier.scale.set(this.barrierR, 6, this.barrierR);
    this.barrier.visible = true;
    this.waves = new Waves(this.game, z, { rand: this.rand, onWaveCleared: (i, last) => this._waveCleared(last) });
    this.game.hud.callout(z.boss === 'final' ? 'ARÈNE FINALE' : `ZONE ${this.zoneI + 1}`, '#fff1c9');
    this.timer = 1.4;
    this.pendingWave = true;
  }

  _waveCleared(lastOfZone) {
    this.stats.wavesCleared++;
    const finalZone = this.zoneI === this.zones.length - 1;
    if (finalZone && lastOfZone) return this._victory();
    this.game.hud.callout(lastOfZone ? 'ZONE TERMINÉE !' : 'VAGUE TERMINÉE !', '#bdeed3');
    this.lastOfZone = lastOfZone;
    this.state = 'pre-reward';
    this.timer = 1.2;
  }

  _openReward() {
    this.state = 'reward';
    const choices = rollRewards(this.rand, this.game.player, 3);
    this.game.hud.showRewards(choices, (r) => this._pick(r));
  }

  _pick(r) {
    r.apply(this.game.player);
    this.game.audio?.sfx.pickup();
    this.stats.rewards.push(r);
    this.game.hud.callout(r.name, '#fff1c9');
    if (this.lastOfZone) {
      this.barrier.visible = false;
      this.zoneI++;
      this.state = 'travel';
      this._setTarget();
    } else {
      this.state = 'fight';
      this.timer = 1.0;
      this.pendingWave = true;
    }
  }

  _victory() {
    this.state = 'victory';
    this.barrier.visible = false;
    this.game.hud.callout('VICTOIRE !', '#ffd25e');
    this.game.player.celebrate = true; // danse de victoire
    this.game.slowmo(0.3, 1.2);
    this.timer = 2.8;
    this.game.audio?.sfx.victory();
  }

  // Appelé par le joueur quand il tombe K.O. (sans plume de phénix)
  defeat() {
    if (this.state === 'defeat' || this.state === 'victory') return;
    this.state = 'defeat';
    this.timer = 2.0;
    this.game.hud.callout('K.O. ...', '#ff8fb1');
    this.game.audio?.sfx.defeat();
  }

  _summary(victory) {
    this.state = 'over';
    const petals = this.game.endRun({ victory, kills: this.stats.kills, waves: this.stats.wavesCleared, threat: this.threat });
    this.game.hud.showSummary({
      petals,
      victory,
      island: this.game.world.gen.island.name,
      seed: this.game.world.seed,
      threat: this.threat,
      waves: this.stats.wavesCleared,
      totalWaves: this.totalWaves,
      zone: Math.min(this.zoneI + 1, this.zones.length),
      ...this.stats,
    });
  }

  update(dt) {
    const g = this.game;
    this.gem.rotation.y += dt * 2;
    this.gem.position.y = 3.2 + Math.sin(this.stats.time * 2) * 0.3;
    this.barrier.material.uniforms.uTime.value += dt;

    switch (this.state) {
      case 'travel': {
        const a = this.zone.arena;
        if (Math.hypot(g.player.position.x - a.x, g.player.position.z - a.z) < a.r - 1.5) this._beginFight();
        break;
      }
      case 'fight':
        if (this.pendingWave) {
          this.timer -= dt;
          if (this.timer <= 0) { this.pendingWave = false; this.waveNumber++; this.waves.startWave(); }
        }
        this.waves.update(dt);
        this._clampToBarrier();
        break;
      case 'pre-reward':
        this.timer -= dt;
        if (this.timer <= 0) this._openReward();
        break;
      case 'victory':
      case 'defeat':
        this.timer -= dt;
        if (this.timer <= 0) this._summary(this.state === 'victory');
        break;
    }
  }

  // Barrière : personne ne sort de l'arène pendant le combat
  _clampToBarrier() {
    const c = this.barrier.position, R = this.barrierR - 0.5;
    for (const e of [this.game.player, ...this.game.mobs]) {
      const dx = e.position.x - c.x, dz = e.position.z - c.z;
      const d = Math.hypot(dx, dz);
      if (d > R) {
        e.position.x = c.x + (dx / d) * R;
        e.position.z = c.z + (dz / d) * R;
        e.velocity.x *= -0.3; e.velocity.z *= -0.3;
      }
    }
  }

  // Cible du guide HUD (balise) ou null
  get guideTarget() { return this.state === 'travel' ? this.beacon.position : null; }
}
