import * as THREE from 'three';
import { Loop } from './Loop.js';
import { Input } from './Input.js';
import { ThirdPersonCamera } from './ThirdPersonCamera.js';
import { OutlinePass } from './OutlinePass.js';
import { Sky } from './Sky.js';
import { Lighting } from './Lighting.js';
import { buildTestArena } from '../world/TestArena.js';
import { PlaceholderHero } from '../entities/PlaceholderHero.js';
import { Hud } from '../ui/Hud.js';

export class Game {
  constructor(container) {
    // Rendu : pixelRatio plafonné à 1,5 pour tenir 60 FPS sur PC modeste
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 600);
    this.outline = new OutlinePass(this.renderer);
    this.sky = new Sky(this.scene);
    this.lighting = new Lighting(this.scene);

    this.input = new Input(this.renderer.domElement);
    this.cam = new ThirdPersonCamera(this.camera, this.input);
    this.hud = new Hud(this);

    buildTestArena(this.scene);
    this.player = new PlaceholderHero(this.scene);
    this.cam.snap(this.player.position);

    this.paused = true;
    addEventListener('resize', () => this.resize());
    this.resize();
    this.loop = new Loop((dt, t) => this.update(dt, t));
  }
  start() { this.loop.start(); }
  resize() {
    this.renderer.setSize(innerWidth, innerHeight);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.outline.setSize(s.x, s.y);
  }
  update(dt) {
    if (!this.paused) this.player.update(dt, this.input, this.cam);
    this.cam.update(dt, this.player.position);
    this.lighting.follow(this.player.position);
    this.sky.update(this.camera);
    this.outline.render(this.scene, this.camera);
    this.hud.update();
    this.input.endFrame();
  }
}
