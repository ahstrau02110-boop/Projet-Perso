import * as THREE from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

/*
  Contours noirs en post-process, à partir du seul tampon de profondeur :
  - silhouette : saut de profondeur relatif entre un pixel et ses voisins ;
  - arête (pli) : laplacien de 1/z. Pour un plan, 1/z est linéaire en espace écran,
    donc son laplacien est nul ; il ne s'allume que sur les changements d'orientation
    (arêtes des blocs voxel, plis des persos).
  Les traits s'estompent avec le brouillard pour ne pas « salir » le lointain.
*/
export class OutlinePass {
  constructor(renderer) {
    this.renderer = renderer;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.target = new THREE.WebGLRenderTarget(size.x, size.y, {
      type: THREE.HalfFloatType,
      samples: 0,
      depthTexture: new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType),
    });
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.target.texture },
        tDepth: { value: this.target.depthTexture },
        uTexel: { value: new THREE.Vector2(1 / size.x, 1 / size.y) },
        uNear: { value: 0.1 },
        uFar: { value: 1000 },
        uFogNear: { value: 40 },
        uFogFar: { value: 110 },
        uThickness: { value: 1.0 },
        uInk: { value: new THREE.Color('#2a2238') },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        #include <packing>
        uniform sampler2D tColor, tDepth;
        uniform vec2 uTexel;
        uniform float uNear, uFar, uFogNear, uFogFar, uThickness;
        uniform vec3 uInk;
        varying vec2 vUv;

        // Profondeur linéaire positive (distance caméra)
        float viewZ(vec2 uv) {
          float d = texture2D(tDepth, uv).x;
          return -perspectiveDepthToViewZ(d, uNear, uFar);
        }
        void main() {
          vec4 col = texture2D(tColor, vUv);
          vec2 o = uTexel * uThickness;
          float zc = viewZ(vUv);
          float zl = viewZ(vUv - vec2(o.x, 0.0));
          float zr = viewZ(vUv + vec2(o.x, 0.0));
          float zd = viewZ(vUv - vec2(0.0, o.y));
          float zu = viewZ(vUv + vec2(0.0, o.y));

          // Silhouette : on ne trace que côté objet le plus proche (trait net, 1 px)
          float zmax = max(max(zl, zr), max(zd, zu));
          float sil = smoothstep(0.04, 0.08, (zmax - zc) / zc);

          // Pli : laplacien de 1/z, normalisé
          float ic = 1.0 / zc;
          float lap = abs((1.0/zl + 1.0/zr + 1.0/zd + 1.0/zu) - 4.0 * ic) / ic;
          // Plis moins sensibles et seulement de près : pas de gribouillis sur le relief en facettes
          float crease = smoothstep(0.006, 0.016, lap) * (1.0 - smoothstep(6.0, 22.0, zc));

          float edge = max(sil, crease);
          // Pas de trait sur le ciel ; fondu avec le brouillard
          float far = step(uFar * 0.9, zc);
          float fogF = smoothstep(uFogNear, uFogFar, zc);
          edge *= (1.0 - far) * (1.0 - fogF) * 0.85;

          gl_FragColor = vec4(mix(col.rgb, uInk, edge), 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.quadScene.add(quad);
    this._initPost(size.x, size.y);
  }
  setSize(w, h) {
    this.w = w; this.h = h;
    if (!this.comp) this._initPost(w, h);
    this.comp.setSize(w, h);
    this.bloom.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
    this.target.setSize(w, h);
    this.material.uniforms.uTexel.value.set(1 / w, 1 / h);
    // Trait un peu plus épais en haute résolution
    // Contours encrés : un peu plus épais qu'avant, selon la résolution
    this.material.uniforms.uThickness.value = Math.max(1, (h / 800) * (this.inkScale || 1.4));
  }
  /*
    Chaîne complète : scène (+ profondeur) → contours → halo lumineux (bloom) →
    étalonnage des couleurs + vignette → écran.
  */
  _initPost(w, h) {
    this.comp = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.5, 0.55, 0.82);
    this.grade = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.comp.texture },
        uExposure: { value: 1 }, uContrast: { value: 1.05 }, uSaturation: { value: 1.05 },
        uLift: { value: new THREE.Color(0, 0, 0) }, uGain: { value: new THREE.Color(1, 1, 1) },
        uVignette: { value: 0.35 }, uFlash: { value: 0 },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D tColor;
        uniform float uExposure, uContrast, uSaturation, uVignette, uFlash;
        uniform vec3 uLift, uGain;
        varying vec2 vUv;
        void main() {
          vec3 c = texture2D(tColor, vUv).rgb * uExposure;
          // Étalonnage : relevé des ombres (lift), gain par canal, contraste, saturation
          c = c * uGain + uLift * (1.0 - c);
          c = (c - 0.18) * uContrast + 0.18;
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(l), c, uSaturation);
          // Vignette douce
          vec2 d = vUv - 0.5;
          c *= 1.0 - uVignette * smoothstep(0.25, 0.85, length(d * vec2(1.25, 1.0)));
          c = mix(c, vec3(1.0), uFlash); // éclair (orage)
          gl_FragColor = vec4(max(c, 0.0), 1.0);
          #include <colorspace_fragment>
        }`,
      depthTest: false, depthWrite: false,
    });
    this.gradeScene = new THREE.Scene();
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.grade);
    q.frustumCulled = false;
    this.gradeScene.add(q);
    this.bloomOn = true;
  }

  // Réglages d'ambiance (arène) : { bloom, exposure, contrast, saturation, lift, gain, vignette, ink, thickness }
  setLook(l = {}) {
    if (!this.grade) return;
    const u = this.grade.uniforms;
    u.uExposure.value = l.exposure ?? 1;
    u.uContrast.value = l.contrast ?? 1.05;
    u.uSaturation.value = l.saturation ?? 1.05;
    u.uLift.value.set(l.lift || '#000000');
    u.uGain.value.set(l.gain || '#ffffff');
    u.uVignette.value = l.vignette ?? 0.35;
    this.bloom.strength = l.bloom ?? 0.5;
    this.bloom.threshold = l.bloomThreshold ?? 0.82;
    this.material.uniforms.uInk.value.set(l.ink || '#1e1828');
    this.inkScale = l.thickness ?? 1.4;
    this.setSize(this.w, this.h);
  }

  render(scene, camera) {
    const u = this.material.uniforms;
    u.uNear.value = camera.near;
    u.uFar.value = camera.far;
    if (scene.fog) { u.uFogNear.value = scene.fog.near; u.uFogFar.value = scene.fog.far; }
    const r = this.renderer;
    r.setRenderTarget(this.target);
    r.render(scene, camera);
    r.setRenderTarget(this.comp);
    r.render(this.quadScene, this.quadCam);
    if (this.bloomOn && this.bloom.strength > 0) this.bloom.render(r, null, this.comp, 0, false);
    r.setRenderTarget(null);
    r.render(this.gradeScene, this.quadCam);
  }
}
