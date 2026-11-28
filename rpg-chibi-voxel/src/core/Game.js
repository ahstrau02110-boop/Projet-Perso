import * as THREE from 'three';
import { Loop } from './Loop.js';
import { Input } from './Input.js';
import { ThirdPersonCamera } from './ThirdPersonCamera.js';
import { OutlinePass } from './OutlinePass.js';
import { Sky } from './Sky.js';
import { Lighting } from './Lighting.js';
import { Arena } from '../duel/Arena.js';
import { DuelCamera } from '../duel/DuelCamera.js';
import { Ascension } from '../duel/Ascension.js';
import { WIND } from '../duel/arenas.js';
import { Weather } from '../duel/Weather.js';
import { Duelist } from '../duel/Duelist.js';
import { pickRoster } from '../data/duelists.js';
import { rng } from '../world/noise.js';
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
import { Save } from '../systems/Save.js';
import { STARTER, CHARACTERS, petalsFor } from '../data/unlocks.js';
import { AudioSystem } from '../audio/Audio.js';
import { Menu } from '../ui/Menu.js';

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
    this.cam = new DuelCamera(this.camera, this.input);
    this.cam.offsetY = 1.5; // vise le haut du torse d'un humain

    // Graine : ?seed=123 ou #seed-123, sinon aléatoire
    const qs = new URLSearchParams(location.search).get('seed') || (location.hash.match(/^#seed-(\d+)$/) || [])[1];
    const seed = qs ? parseInt(qs, 10) || 1 : Math.floor(Math.random() * 1e9);
    // Mode duel : arène fermée (l'île procédurale reste disponible dans src/world)
    this.world = new Arena(this.scene, { seed, name: 'Cour du dojo' });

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

    // Méta-progression (profil chargé avant la création du jeu, voir main.js)
    this.save = Save.profile;
    this.refreshUnlocks();
    this.audio = new AudioSystem();
    this.mode = 'menu'; // 'menu' | 'run'
    this._spawnPlayer(CHARACTERS[this.save.character] || CHARACTERS.kaito);
    this._dummiesPlaced = false;
    this.cam.snap(this.player.position);
    this.cam.raycast = (from, dir, max) => Math.max(0.6, this.world.cameraRaycast(from, dir, max) - 0.3);
    this.cam.aimRaycast = (from, dir, max) => this.world.shotRaycast(from, dir, max);

    // Taches d'ombre (1 appel de dessin pour tous les mobs éloignés)
    this.blobs = new THREE.InstancedMesh(new THREE.CircleGeometry(0.45, 16).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false }), 64);
    this.blobs.frustumCulled = false;
    this.blobs.count = 0;
    this.scene.add(this.blobs);
    this._m4 = new THREE.Matrix4();

    this.setArena('dojo');
    this.hud = new Hud(this);
    this.menu = new Menu(this);
    this.applyOptions(this.save.options);
    this.paused = true;
    addEventListener('resize', () => this.resize());
    this.resize();
    this.loop = new Loop((dt, t) => this.update(dt, t));
  }
  start() { this.loop.start(); }

  /*
    Change d'arène : décor, ciel, brouillard, lumières, étalonnage, météo.
  */
  setArena(id) {
    const def = this.world.build(id);
    const [top, hor, bot] = def.sky;
    this.sky.top.set(top); this.sky.horizon.set(hor); this.sky.bottom.set(bot);
    this.scene.fog.color.set(hor);
    this.sky.setFogRange(def.fog[0], def.fog[1]);
    const L = this.lighting;
    L.sun.color.set(def.sun.color); L.sun.intensity = def.sun.intensity;
    L.sunDir.set(...def.sun.dir).normalize();
    L.hemi.color.set(def.hemi[0]); L.hemi.groundColor.set(def.hemi[1]); L.hemi.intensity = def.hemi[2];
    this.baseHemi = def.hemi[2];
    this.outline.setLook(def.look);
    this.weather?.dispose();
    this.weather = def.weather && !this.reducedFx ? new Weather(this.scene, def.weather) : null;
    this.storm = !!def.storm;
    this.stormT = 4;
    this.resize();
  }

  // Ambiance : vent, météo, orage (éclairs)
  _ambience(dt) {
    WIND.value += dt;
    this.weather?.update(dt, this.camera);
    const u = this.outline.grade?.uniforms;
    if (!u) return;
    if (this.storm) {
      this.stormT -= dt;
      if (this.stormT <= 0) {
        this.stormT = 5 + Math.random() * 8;
        this.flash = this.reducedFx ? 0.15 : 0.6;
        setTimeout(() => this.audio?.sfx.thunder(), 300 + Math.random() * 600);
      }
    }
    this.flash = Math.max(0, (this.flash || 0) - dt * 2.5);
    u.uFlash.value = this.flash;
    this.lighting.hemi.intensity = (this.baseHemi || 1) * (1 + this.flash * 2);
  }

  // Contenu disponible dans les récompenses (départ + achats au dojo)
  refreshUnlocks() { this.unlocked = new Set([...STARTER, ...Save.profile.unlocked]); }

  _spawnPlayer(charDef) {
    if (this.player) { this.scene.remove(this.player.root); this.combat.remove(this.player); }
    this.player = new Player(this, charDef);
    this.player.spawnPoint = new THREE.Vector3(0, 0.05, -5);
    this.player.position.copy(this.player.spawnPoint);
    this.combat.add(this.player);
  }

  // Lance une run avec le personnage choisi (depuis le menu)
  startRun(charId) {
    const def = CHARACTERS[charId] || CHARACTERS.kaito;
    this._spawnPlayer(def);
    this.player.applyLoadout(def.loadout);
    this.cam.snap(this.player.position);
    this.cam.yaw = Math.PI; this.cam.pitch = 0.35;
    this.mode = 'run';
    this.menu.hide();
    // Adversaires de l'ascension, tirés selon la graine (un par étage)
    this.roster = pickRoster(rng(this.world.seed * 31 + 5));
    this.run = new Ascension(this, { floors: this.roster.length, makeOpponent: (i, threat) => this._makeDuelist(i, threat) });
    this.hud.enterRun();
    // La partie démarre même si le navigateur refuse la capture de la souris (cadre isolé)
    this.paused = false;
    this.input.requestLock();
  }

  // Duelliste de l'étage i (niveau selon l'étage et la menace)
  _makeDuelist(i, threat) {
    const d = new Duelist(this, this.roster[i], new THREE.Vector3(0, 0.05, 5), { level: 1 + i * 0.25 + threat * 0.5 });
    d.facing = Math.PI;
    return d;
  }

  // Fin de run : pétales, statistiques et menace enregistrés ; renvoie les pétales gagnés
  endRun({ victory, kills, waves, threat }) {
    const p = Save.profile;
    const petals = petalsFor({ kills, waves, victory, threat });
    p.petals += petals;
    p.runs++;
    p.kills += kills;
    if (victory) { p.wins++; p.threat = threat + 1; p.bestThreat = Math.max(p.bestThreat, p.threat); }
    Save.write();
    return petals;
  }

  // Options : volumes, sensibilité, effets réduits, FPS, qualité
  applyOptions(o) {
    this.audio.setVolumes({ master: o.master, music: o.music, sfx: o.sfx });
    this.cam.sensitivity = 0.0025 * o.sensitivity;
    this.reducedFx = !!o.reducedFx;
    this.cam.reduced = this.reducedFx;
    this.particles.scale = this.reducedFx ? 0.4 : 1;
    document.getElementById('fps').style.display = o.showFps ? '' : 'none';
    const low = o.quality === 'basse';
    this.quality = o.quality;
    this.maxRatio = low ? 1 : Math.min(devicePixelRatio, 1.5);
    this.ratio = this.maxRatio;
    this.renderer.setPixelRatio(this.ratio);
    this.lighting.sun.castShadow = !low;
    if (this.outline.bloom) this.outline.bloomOn = !low;
    this.resize();
  }
  slowmo(scale, duration) { this.slowScale = scale; this.slowT = Math.max(this.slowT, duration); }
  setViewDistance(d) {
    this.world.setViewDistance(d);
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

  // Menu : la caméra tourne lentement autour de l'île
  _menuCamera(dt) {
    this.menuT = (this.menuT || 0) + dt * 0.05;
    this.camera.position.set(Math.cos(this.menuT) * 13, 4.5, Math.sin(this.menuT) * 13);
    this.camera.lookAt(0, 1.2, 0);
  }
  /*
    Résolution adaptative (qualité normale) : si les FPS restent sous 50, on baisse la
    résolution interne par paliers (min 0,7) ; on la remonte quand il y a de la marge.
  */
  _adaptResolution(dt) {
    if (this.quality === 'basse') return;
    this.adaptT = (this.adaptT || 0) + dt;
    if (this.adaptT < 2) return;
    this.adaptT = 0;
    const fps = this.loop.fps;
    let r = this.ratio;
    if (fps < 50 && r > 0.7) r = Math.max(0.7, r - 0.15);
    else if (fps > 58 && r < this.maxRatio) r = Math.min(this.maxRatio, r + 0.1);
    if (r !== this.ratio) { this.ratio = r; this.renderer.setPixelRatio(r); this.resize(); }
  }

  _musicMood() {
    const m = this.audio?.music;
    if (!m) return;
    const r = this.run;
    const boss = this.mobs.some((x) => x.alive && x.isBoss);
    m.setMood(this.mode !== 'run' || !r || r.state !== 'fight' ? 'calme' : boss ? 'boss' : 'combat');
  }

  _updateBlobs() {
    // Ombre réelle : boss + les 3 ennemis les plus proches (< 14 m) ; tache d'ombre pour les autres
    const near = this.mobs.filter((m) => m.alive && !m.isBoss && (m.camD ?? 99) < 14).sort((a, b) => a.camD - b.camD).slice(0, 3);
    for (const m of this.mobs) m.setShadow(m.isBoss || near.includes(m));
    let n = 0;
    for (const m of this.mobs) {
      if (m.castsShadow || n >= 64 || m.state === 'dead') continue;
      const gh = this.world.groundHeight(m.position.x, m.position.z);
      this._m4.makeScale(m.scale, 1, m.scale).setPosition(m.position.x, (gh > -Infinity ? gh : m.position.y) + 0.03, m.position.z);
      this.blobs.setMatrixAt(n++, this._m4);
    }
    this.blobs.count = n;
    this.blobs.instanceMatrix.needsUpdate = true;
  }

  addMob(m) { this.mobs.push(m); this.hud.mobBar(m); }
  onMobKilled(m) { this.kills++; if (this.run) this.run.stats.kills++; this.hud.removeMobBar(m); }

  update(rawDt) {
    // Arrêt sur image (hitstop) : la simulation ralentit, le rendu continue
    let dt = rawDt;
    if (this.reducedFx) this.hitstop = 0; // effets réduits : pas d'arrêt sur image
    if (this.hitstop > 0) { this.hitstop -= rawDt; dt = rawDt * 0.08; }
    // Ralenti (finisher, contre parfait)
    if (this.slowT > 0) { this.slowT -= rawDt; dt *= this.slowScale; }
    this.world.update(this.player.position);
    // Île prête : affichage du menu (mannequins de test avec ?dummies)
    if (!this._dummiesPlaced && this.world.ready) {
      if (new URLSearchParams(location.search).has('dummies')) this._placeDummies();
      this._dummiesPlaced = true;
      this.menu.show('main');
    }
    // On attend que le chunk sous le joueur soit chargé avant de simuler
    const p = this.player.position;
    this.hud.loading(this.world.progress);
    if (this.mode === 'run' && !this.paused && !this.modal && this.world.ready) {
      this.player.update(dt, this.input, this.cam, this.world);
      for (const e of this.entities) e.update(dt);
      for (const m of this.mobs) m.update(dt);
      this.mobs = this.mobs.filter((m) => !m.removed);
      this._updateBlobs();
      this.run?.update(dt);
      if (this.run && this.run.state !== 'over') this.run.stats.time += rawDt; // temps réel (hors ralentis)
      this.projectiles.update(dt);
      this.spells.update(dt);
    }
    this.particles.update(dt);
    this.vfx.update(dt);
    if (this.input.justPressed('F3')) this.hud.toggleDebug();
    if (this.mode === 'menu') this._menuCamera(rawDt);
    else this.cam.update(dt, p);
    this._musicMood();
    this._ambience(rawDt);
    this._adaptResolution(rawDt);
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
