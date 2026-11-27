import * as THREE from 'three';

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
          #include <colorspace_fragment>
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.quadScene.add(quad);
  }
  setSize(w, h) {
    this.target.setSize(w, h);
    this.material.uniforms.uTexel.value.set(1 / w, 1 / h);
    // Trait un peu plus épais en haute résolution
    this.material.uniforms.uThickness.value = Math.max(1, Math.round(h / 900));
  }
  render(scene, camera) {
    const u = this.material.uniforms;
    u.uNear.value = camera.near;
    u.uFar.value = camera.far;
    if (scene.fog) { u.uFogNear.value = scene.fog.near; u.uFogFar.value = scene.fog.far; }
    const r = this.renderer;
    r.setRenderTarget(this.target);
    r.render(scene, camera);
    r.setRenderTarget(null);
    r.render(this.quadScene, this.quadCam);
  }
}
