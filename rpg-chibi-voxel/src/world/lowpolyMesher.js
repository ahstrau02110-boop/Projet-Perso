import { B, LINEAR, isDecor } from './blocks.js';
import { CX, CY, CZ, PAD, S, SEA } from './generator.js';
import { hash2 } from './noise.js';

/*
  Rendu low-poly du terrain à partir des voxels (la génération ne change pas) :
  - hauteur de chaque coin de la grille = moyenne des 4 colonnes voisines (+ léger bruit
    déterministe) → relief continu en facettes, partagé exactement avec la physique (hf) ;
  - 2 triangles plats par case (diagonale (0,0)-(1,1)), couleur par facette, pentes raides
    teintées roche ;
  - eau : quads plats au niveau de la mer.
  Les objets de décor (arbres, rochers, piliers) sont rendus à part en instances.
*/
const N = CX + 2 * PAD; // colonnes -PAD..CX+PAD-1
const W4 = [1, 3, 3, 1]; // noyau binomial de lissage (4x4 colonnes autour d'un coin)
const H = CX + 1; // coins 0..16

export function meshLowPoly(gen, vol, cx, cz) {
  const get = (x, y, z) => vol[(x + PAD) + (z + PAD) * S + y * S * S];
  const top = new Float32Array(N * N);
  const type = new Uint8Array(N * N);
  const water = new Uint8Array(N * N);
  for (let lz = -PAD; lz < CZ + PAD; lz++) {
    for (let lx = -PAD; lx < CX + PAD; lx++) {
      const i = (lx + PAD) + (lz + PAD) * N;
      for (let y = CY - 1; y >= 0; y--) {
        const b = get(lx, y, lz);
        if (b === B.AIR || isDecor(b)) continue;
        if (b === B.WATER) { water[i] = 1; continue; }
        top[i] = y + 1;
        type[i] = b;
        break;
      }
    }
  }
  const wx0 = cx * CX, wz0 = cz * CZ;
  const hf = new Float32Array(H * H);
  const col = new Float32Array(H * H * 3);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < H; i++) {
      // Coin (i, j) : colonnes i-2..i+1 / j-2..j+1, pondérées 1-3-3-1 (lissage des marches)
      let h = 0, r = 0, g = 0, bl = 0, wsum = 0, csum = 0;
      const t = gen.tint(wx0 + i, wz0 + j);
      for (let dj = 0; dj < 4; dj++) {
        for (let di = 0; di < 4; di++) {
          const k = (i + di - 2 + PAD) + (j + dj - 2 + PAD) * N;
          const w = W4[di] * W4[dj];
          h += top[k] * w; wsum += w;
          // Couleur : seulement les 4 colonnes au contact du coin (transitions nettes)
          if (di === 0 || di === 3 || dj === 0 || dj === 3) continue;
          const c = type[k] * 6;
          r += LINEAR[c] + (LINEAR[c + 3] - LINEAR[c]) * t;
          g += LINEAR[c + 1] + (LINEAR[c + 4] - LINEAR[c + 1]) * t;
          bl += LINEAR[c + 2] + (LINEAR[c + 5] - LINEAR[c + 2]) * t;
          csum++;
        }
      }
      const jit = (hash2(wx0 + i, wz0 + j, gen.seed + 99) - 0.5) * 0.18;
      hf[i + j * H] = h / wsum + jit;
      col.set([r / csum, g / csum, bl / csum], (i + j * H) * 3);
    }
  }

  // Couleur des pentes raides (roche / grès selon le biome)
  const rockT = (gen.island?.biome === 2 ? B.SANDSTONE : B.STONE) * 6;
  const pos = [], nrm = [], clr = [];
  const tri = (a, b, c) => {
    const ax = a[0], ay = a[1], az = a[2];
    const ux = b[0] - ax, uy = b[1] - ay, uz = b[2] - az;
    const vx = c[0] - ax, vy = c[1] - ay, vz = c[2] - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    // Couleur moyenne de la facette, virant à la roche sur les pentes
    let r = (a[3] + b[3] + c[3]) / 3, g = (a[4] + b[4] + c[4]) / 3, bl = (a[5] + b[5] + c[5]) / 3;
    const steep = Math.min(1, Math.max(0, (0.82 - ny) / 0.25));
    r += (LINEAR[rockT] - r) * steep; g += (LINEAR[rockT + 1] - g) * steep; bl += (LINEAR[rockT + 2] - bl) * steep;
    // Légère variation par facette (aspect low-poly)
    const v = 0.96 + hash2(Math.floor(ax * 7 + cx * 131), Math.floor(az * 7 + ay * 3), 7) * 0.08;
    for (const p of [a, b, c]) { pos.push(p[0], p[1], p[2]); nrm.push(nx, ny, nz); clr.push(r * v, g * v, bl * v); }
  };
  const V = (i, j) => {
    const k = i + j * H;
    return [wx0 + i, hf[k], wz0 + j, col[k * 3], col[k * 3 + 1], col[k * 3 + 2]];
  };
  for (let j = 0; j < CZ; j++) {
    for (let i = 0; i < CX; i++) {
      const v00 = V(i, j), v10 = V(i + 1, j), v01 = V(i, j + 1), v11 = V(i + 1, j + 1);
      tri(v00, v11, v10);
      tri(v00, v01, v11);
    }
  }

  // Eau : un quad par colonne inondée
  const wpos = [], wnrm = [], wclr = [];
  const wy = SEA + 1 - 0.14;
  const wc = B.WATER * 6;
  for (let lz = 0; lz < CZ; lz++) {
    for (let lx = 0; lx < CX; lx++) {
      if (!water[(lx + PAD) + (lz + PAD) * N]) continue;
      const x = wx0 + lx, z = wz0 + lz;
      const t = gen.tint(x, z);
      const c = [0, 1, 2].map((q) => LINEAR[wc + q] + (LINEAR[wc + 3 + q] - LINEAR[wc + q]) * t);
      for (const [px, pz] of [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]) {
        wpos.push(x + px, wy, z + pz); wnrm.push(0, 1, 0); wclr.push(...c);
      }
    }
  }
  const pack = (p, n, c) => ({ position: new Float32Array(p), normal: new Float32Array(n), color: new Float32Array(c) });
  return { solid: pack(pos, nrm, clr), water: pack(wpos, wnrm, wclr), hf };
}

// Hauteur du sol dans une cellule (même découpage en triangles que le maillage)
export function sampleHF(hf, lx, lz) {
  const i = Math.min(CX - 1, Math.max(0, Math.floor(lx))), j = Math.min(CZ - 1, Math.max(0, Math.floor(lz)));
  const fx = lx - i, fz = lz - j;
  const h00 = hf[i + j * H], h10 = hf[i + 1 + j * H], h01 = hf[i + (j + 1) * H], h11 = hf[i + 1 + (j + 1) * H];
  if (fx >= fz) return h00 + fx * (h10 - h00) + fz * (h11 - h10);
  return h00 + fz * (h01 - h00) + fx * (h11 - h01);
}
