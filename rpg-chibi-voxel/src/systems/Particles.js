import * as THREE from 'three';

/*
  Particules simples (petits cubes pastel) en InstancedMesh : 1 seul appel de rendu.
  Utilisées pour impacts, poussière de roulade/réception, éclats de projectile.
*/
const MAX = 400;
export class Particles {
  constructor(scene) {
    this.mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      MAX,
    );
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.p = [];
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._s = new THREE.Vector3();
    this._c = new THREE.Color();
  }
  // Gerbe de n particules autour de pos
  burst(pos, { n: n0 = 8, color = '#ffffff', speed = 3, up = 2, size = 0.12, life = 0.5, gravity = 9 } = {}) {
    const n = Math.max(1, Math.round(n0 * (this.scale ?? 1))); // moins de particules en effets réduits
    for (let i = 0; i < n; i++) {
      if (this.p.length >= MAX) this.p.shift();
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.6);
      this.p.push({
        x: pos.x, y: pos.y, z: pos.z,
        vx: Math.cos(a) * s, vy: up * (0.5 + Math.random()), vz: Math.sin(a) * s,
        life, max: life, size: size * (0.6 + Math.random() * 0.6), gravity,
        rot: Math.random() * 6, color: new THREE.Color(color),
      });
    }
  }
  update(dt) {
    let n = 0;
    for (let i = this.p.length - 1; i >= 0; i--) {
      const q = this.p[i];
      q.life -= dt;
      if (q.life <= 0) { this.p.splice(i, 1); continue; }
      q.vy -= q.gravity * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      q.rot += dt * 6;
      const k = q.size * (q.life / q.max);
      this._e.set(q.rot, q.rot * 0.7, 0);
      this._m.compose(this._s.set(q.x, q.y, q.z), this._q.setFromEuler(this._e), new THREE.Vector3(k, k, k));
      this.mesh.setMatrixAt(n, this._m);
      this.mesh.setColorAt(n, q.color);
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
