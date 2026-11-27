import * as THREE from 'three';
import { toon } from '../core/ToonMaterials.js';

// Terrain de test de la phase 1 : sol en blocs pastel + quelques cubes (remplacé en phase 2)
export function buildTestArena(scene) {
  const group = new THREE.Group();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const colors = ['#b8e6a6', '#c4ecb2', '#a9dc9a'];
  // Sol : InstancedMesh par teinte (3 appels de rendu au lieu de 4 096)
  const N = 64;
  const per = colors.map(() => []);
  for (let x = -N / 2; x < N / 2; x++) {
    for (let z = -N / 2; z < N / 2; z++) {
      const h = (x * 7 + z * 13) & 7;
      per[h % 3].push([x + 0.5, -0.5, z + 0.5]);
    }
  }
  const m = new THREE.Matrix4();
  per.forEach((list, i) => {
    const inst = new THREE.InstancedMesh(box, toon(colors[i]), list.length);
    list.forEach((p, j) => inst.setMatrixAt(j, m.makeTranslation(...p)));
    inst.receiveShadow = true;
    group.add(inst);
  });
  // Quelques blocs pastel pour juger du rendu toon + contours
  const deco = [
    ['#ffd6e7', 4, 0, -5, 1, 1, 1], ['#ffe9b8', 5, 0, -5, 1, 2, 1], ['#cfe3ff', -6, 0, -3, 2, 1, 2],
    ['#e5d4ff', -3, 0, 6, 1, 3, 1], ['#fff1c9', 8, 0, 4, 3, 1, 1], ['#bfeee0', -9, 0, -9, 2, 2, 2],
  ];
  for (const [c, x, y, z, w, h, d] of deco) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon(c));
    mesh.position.set(x + w / 2, y + h / 2, z + d / 2);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  // Eau semi-transparente
  const water = new THREE.Mesh(
    new THREE.BoxGeometry(6, 0.9, 4),
    toon('#9fd8ff', { transparent: true, opacity: 0.55, depthWrite: false }),
  );
  water.position.set(12, -0.45 + 0.01, -10);
  group.add(water);
  scene.add(group);
  return group;
}
