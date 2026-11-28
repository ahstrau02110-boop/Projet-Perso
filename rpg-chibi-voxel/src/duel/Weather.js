import * as THREE from 'three';

/*
  Météo d'arène en particules instanciées (1 appel de dessin), recyclées dans une boîte
  autour de la caméra : pétales, feuilles, pluie, neige, poussière dorée.
*/
const KINDS = {
  petals: { n: 260, color: '#ffc4da', size: [0.09, 0.06], fall: 0.9, drift: 1.2, spin: 3 },
  leaves: { n: 200, color: '#b7d36a', size: [0.11, 0.07], fall: 1.1, drift: 1.5, spin: 4 },
  rain: { n: 900, color: '#bcd4ff', size: [0.012, 0.55], fall: 16, drift: 0.5, spin: 0, opacity: 0.55 },
  snow: { n: 600, color: '#ffffff', size: [0.06, 0.06], fall: 1.2, drift: 0.8, spin: 1 },
  dust: { n: 220, color: '#ffd9a0', size: [0.04, 0.04], fall: -0.05, drift: 0.4, spin: 0.5, glow: true },
};

export class Weather {
  constructor(scene, kind) {
    const k = (this.k = KINDS[kind]);
    this.scene = scene;
    const geo = new THREE.PlaneGeometry(k.size[0], k.size[1]);
    const color = new THREE.Color(k.color);
    if (k.glow) color.multiplyScalar(2.2); // assez lumineux pour le halo (bloom)
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({
      color, side: THREE.DoubleSide, transparent: true, opacity: k.opacity ?? 0.9, depthWrite: false, fog: true,
    }), k.n);
    this.mesh.frustumCulled = false;
    this.p = [];
    for (let i = 0; i < k.n; i++) this.p.push({ x: (Math.random() - 0.5) * 40, y: Math.random() * 16, z: (Math.random() - 0.5) * 40, r: Math.random() * 6, ph: Math.random() * 6 });
    scene.add(this.mesh);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1);
    this.t = 0;
  }
  update(dt, cam) {
    const k = this.k;
    this.t += dt;
    const c = cam.position;
    for (let i = 0; i < this.p.length; i++) {
      const q = this.p[i];
      q.y -= k.fall * dt;
      q.x += Math.sin(this.t * 0.7 + q.ph) * k.drift * dt + k.drift * 0.4 * dt;
      q.z += Math.cos(this.t * 0.5 + q.ph) * k.drift * dt * 0.6;
      q.r += k.spin * dt;
      // Recyclage dans une boîte de 40 m centrée sur la caméra
      if (q.y < -0.2) q.y += 16; if (q.y > 16) q.y -= 16;
      const dx = q.x - c.x, dz = q.z - c.z;
      if (dx > 20) q.x -= 40; if (dx < -20) q.x += 40;
      if (dz > 20) q.z -= 40; if (dz < -20) q.z += 40;
      if (k.spin) this._e.set(q.r, q.r * 0.7, q.r * 0.3); else this._e.set(0, Math.atan2(c.x - q.x, c.z - q.z), 0.08);
      this._m.compose(this._v.set(q.x, q.y, q.z), this._q.setFromEuler(this._e), this._s);
      this.mesh.setMatrixAt(i, this._m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
