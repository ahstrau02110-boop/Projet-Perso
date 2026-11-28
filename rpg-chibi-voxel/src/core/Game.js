import * as THREE from 'three';
import { Loop } from './Loop.js';
import { Input } from './Input.js';
import { ThirdPersonCamera } from './ThirdPersonCamera.js';
import { OutlinePass } from './OutlinePass.js';
import { Sky } from './Sky.js';
import { Lighting } from './Lighting.js';
import { World } from '../world/World.js';
import { Player } from '../entities/Player.js';
import { Hud } from '../ui/Hud.js';
import { Combat } from '../systems/Combat.js';
import { Projectiles } from '../systems/Projectiles.js';
import { Particles } from '../systems/Particles.js';
import { TrainingDummy } from '../entities/TrainingDummy.js';
import { Run } from '../systems/Run.js';
import { Spells } from '../systems/Spells.js';
import { Relics } from '../systems/Relics.js';
import { Vfx } from '../systems/Vfx.js';
import { Synergies } from '../systems/Synergies.js';

export class Game {
  constructor(container) {
    // Rendu : pixelRatio plafonné à 1,5 pour tenir 60 FPS sur PC modeste
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false; // stats cumulées sur les 2 passes
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 600);
    this.outline = new OutlinePass(this.renderer);
    this.sky = new Sky(this.scene);
    this.lighting = new Lighting(this.scene);

    this.input = new Input(this.renderer.domElement);
    this.cam = new ThirdPersonCamera(this.camera, this.input);
    this.cam.offsetY = 1.5; // vise le haut du torse d'un humain

    // Graine : ?seed=123 dans l'URL, sinon aléatoire
    const qs = new URLSearchParams(location.search).get('seed');
    const seed = qs ? parseInt(qs, 10) || 1 : Math.floor(Math.random() * 1e9);
    // Île compacte entièrement chargée (pas de streaming)
    const style = new URLSearchParams(location.search).has('voxel') ? 'voxel' : 'lowpoly';
    this.world = new World(this.scene, seed, 6, { island: true, style });
    this.sky.setFogRange(60, 175);

    this.combat = new Combat(this);
    this.projectiles = new Projectiles(this);
    this.particles = new Particles(this.scene);
    this.vfx = new Vfx(this);
    this.spells = new Spells(this);
    this.relics = new Relics(this);
    this.synergies = new Synergies(this);
    this.entities = [];
    this.mobs = [];
    this.kills = 0;
    this.hitstop = 0;
    this.slowT = 0; this.slowScale = 1;

    this.player = new Player(this);
    const start = this.world.gen.island.arenas[0];
    this.player.spawnPoint = new THREE.Vector3(start.x + 0.5, start.level + 1.05, start.z + 0.5);
    this.player.position.copy(this.player.spawnPoint);
    this.combat.add(this.player);
    this._dummiesPlaced = false;
    this.cam.snap(this.player.position);
    this.cam.raycast = (from, dir, max) => Math.max(0.6, this.world.cameraRaycast(from, dir, max) - 0.3);
    this.cam.aimRaycast = (from, dir, max) => this.world.shotRaycast(from, dir, max);

    this.hud = new Hud(this);
    this.paused = true;
    addEventListener('resize', () => this.resize());
    this.resize();
    this.loop = new Loop((dt, t) => this.update(dt, t));
  }
  start() { this.loop.start(); }
  slowmo(scale, duration) { this.slowScale = scale; this.slowT = Math.max(this.slowT, duration); }
  setViewDistance(d) {
    this.world.setViewDistance(d);
    localStorage.setItem('mollune.view', String(d));
    // Brouillard calé sur la distance de vue : les chunks apparaissent dans la brume
    const far = d * 16;
    this.sky.setFogRange(far * 0.45, far * 0.95);
  }
  resize() {
    this.renderer.setSize(innerWidth, innerHeight);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.outline.setSize(s.x, s.y);
  }
  // Mannequins d'entraînement autour du point de départ (cibles de test du combat)
  _placeDummies() {
    const sp = this.player.spawnPoint;
    const spots = [[4, 3, false], [-4, 4, false], [1, 6, false], [-6, -5, true]];
    if (!this.world.ready) return;
    for (const [dx, dz, launcher] of spots) {
      const x = Math.floor(sp.x + dx) + 0.5, z = Math.floor(sp.z + dz) + 0.5;
      const y = this.world.surfaceY(Math.floor(x), Math.floor(z));
      this.entities.push(new TrainingDummy(this, new THREE.Vector3(x, y, z), { launcher }));
    }
    this._dummiesPlaced = true;
  }

  addMob(m) { this.mobs.push(m); this.hud.mobBar(m); }
  onMobKilled(m) { this.kills++; if (this.run) this.run.stats.kills++; this.hud.removeMobBar(m); }

  update(rawDt) {
    // Arrêt sur image (hitstop) : la simulation ralentit, le rendu continue
    let dt = rawDt;
    if (this.hitstop > 0) { this.hitstop -= rawDt; dt = rawDt * 0.08; }
    // Ralenti (finisher, contre parfait)
    if (this.slowT > 0) { this.slowT -= rawDt; dt *= this.slowScale; }
    this.world.update(this.player.position);
    // Île prête : vagues dans l'arène de départ (mannequins seulement avec ?dummies)
    if (!this._dummiesPlaced && this.world.ready) {
      if (new URLSearchParams(location.search).has('dummies')) this._placeDummies();
      else this._dummiesPlaced = true;
      this.run = new Run(this);
    }
    // On attend que le chunk sous le joueur soit chargé avant de simuler
    const p = this.player.position;
    this.hud.loading(this.world.progress);
    if (!this.paused && !this.modal && this.world.ready) {
      this.player.update(dt, this.input, this.cam, this.world);
      for (const e of this.entities) e.update(dt);
      for (const m of this.mobs) m.update(dt);
      this.mobs = this.mobs.filter((m) => !m.removed);
      this.run?.update(dt);
      if (this.run && this.run.state !== 'over') this.run.stats.time += rawDt; // temps réel (hors ralentis)
      this.projectiles.update(dt);
      this.spells.update(dt);
    }
    this.particles.update(dt);
    this.vfx.update(dt);
    if (this.input.justPressed('F3')) this.hud.toggleDebug();
    this.cam.update(dt, p);
    // Caméra collée au héros (passage étroit) : on le masque pour ne pas boucher la vue
    this.player.root.visible = this.cam.currentDist > 1.1;
    this.lighting.follow(p);
    this.sky.update(this.camera);
    this.renderer.info.reset();
    this.outline.render(this.scene, this.camera);
    this.hud.update(rawDt);
    this.input.endFrame();
  }
}
