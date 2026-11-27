import * as THREE from 'three';

// Ciel dégradé pastel (sphère inversée qui suit la caméra) + couleur de brouillard assortie
export class Sky {
  constructor(scene) {
    this.top = new THREE.Color('#6fa8e6');
    this.horizon = new THREE.Color('#d9e8f2');
    this.bottom = new THREE.Color('#e8eef0');
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: this.top },
        uHorizon: { value: this.horizon },
        uBottom: { value: this.bottom },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p.xyww; // toujours au plan lointain
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop, uHorizon, uBottom;
        varying vec3 vDir;
        void main() {
          float h = vDir.y;
          vec3 c = h > 0.0
            ? mix(uHorizon, uTop, pow(smoothstep(0.0, 0.6, h), 0.8))
            : mix(uHorizon, uBottom, smoothstep(0.0, -0.3, h));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
    scene.add(this.mesh);
    scene.background = null;
    scene.fog = new THREE.Fog(this.horizon.clone(), 40, 110);
  }
  update(camera) {
    this.mesh.position.copy(camera.position);
  }
  setFogRange(near, far) {
    this.mesh.parent.fog.near = near;
    this.mesh.parent.fog.far = far;
  }
}
