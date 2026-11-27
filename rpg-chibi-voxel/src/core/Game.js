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

    // Graine : ?seed=123 dans l'URL, sinon aléatoire
    const qs = new URLSearchParams(location.search).get('seed');
    const seed = qs ? parseInt(qs, 10) || 1 : Math.floor(Math.random() * 1e9);
    const view = parseInt(localStorage.getItem('mollune.view') || '6', 10);
    this.world = new World(this.scene, seed, view);
    this.setViewDistance(view);

    this.player = new Player(this.scene);
    this.player.position.copy(this.world.findSpawn());
    this.cam.snap(this.player.position);
    this.cam.raycast = (from, dir, max) => Math.max(0.6, this.world.cameraRaycast(from, dir, max) - 0.3);

    this.hud = new Hud(this);
    this.paused = true;
    addEventListener('resize', () => this.resize());
    this.resize();
    this.loop = new Loop((dt, t) => this.update(dt, t));
  }
  start() { this.loop.start(); }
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
  update(dt) {
    this.world.update(this.player.position);
    // On attend que le chunk sous le joueur soit chargé avant de simuler
    const p = this.player.position;
    if (!this.paused && this.world.isLoaded(p.x, p.z)) this.player.update(dt, this.input, this.cam, this.world);
    if (this.input.justPressed('F3')) this.hud.toggleDebug();
    this.cam.update(dt, p);
    // Caméra collée au héros (passage étroit) : on le masque pour ne pas boucher la vue
    this.player.root.visible = this.cam.currentDist > 1.1;
    this.lighting.follow(p);
    this.sky.update(this.camera);
    this.renderer.info.reset();
    this.outline.render(this.scene, this.camera);
    this.hud.update();
    this.input.endFrame();
  }
}
