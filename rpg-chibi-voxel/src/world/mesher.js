import { B, LINEAR, isOpaque } from './blocks.js';
import { CX, CY, CZ, PAD, S } from './generator.js';

/*
  Maillage par faces visibles (suppression des faces cachées) avec occlusion ambiante
  par sommet. Chaque face = 1 quad ; tangentes (u, v) choisies pour que u × v = normale
  (ordre anti-horaire vu de l'extérieur).
*/
const FACES = [
  { n: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1] },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: [0, 0, -1], u: [0, 1, 0], v: [1, 0, 0] },
];
const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]];
const AO_LEVELS = [0.62, 0.76, 0.89, 1.0];
const WATER_DROP = 0.14; // la surface de l'eau est légèrement sous le bord du bloc

class Buffers {
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.idx = []; this.count = 0; }
  finish() {
    const big = this.count > 65535;
    return {
      position: new Float32Array(this.pos),
      normal: new Int8Array(this.nrm),
      color: new Float32Array(this.col),
      index: big ? new Uint32Array(this.idx) : new Uint16Array(this.idx),
    };
  }
}

export function meshVolume(gen, vol, cx, cz) {
  const get = (x, y, z) => {
    if (y < 0) return B.STONE;
    if (y >= CY) return B.AIR;
    return vol[(x + PAD) + (z + PAD) * S + y * S * S];
  };
  const solid = new Buffers();
  const water = new Buffers();
  const wx0 = cx * CX, wz0 = cz * CZ;

  for (let y = 0; y < CY; y++) {
    for (let z = 0; z < CZ; z++) {
      for (let x = 0; x < CX; x++) {
        const b = get(x, y, z);
        if (b === B.AIR) continue;
        const isWater = b === B.WATER;
        for (const f of FACES) {
          const nx = x + f.n[0], ny = y + f.n[1], nz = z + f.n[2];
          const nb = get(nx, ny, nz);
          // Opaque : face visible si le voisin n'est pas opaque. Eau : seulement contre l'air.
          if (isWater ? nb !== B.AIR : isOpaque(nb)) continue;
          if (isWater && f.n[1] === -1) continue;
          emitFace(isWater ? water : solid, gen, get, b, x, y, z, f, wx0, wz0, isWater);
        }
      }
    }
  }
  return { solid: solid.finish(), water: water.finish() };
}

function emitFace(buf, gen, get, b, x, y, z, f, wx0, wz0, isWater) {
  const { n, u, v } = f;
  const bx = x + (n[0] > 0 ? 1 : 0), by = y + (n[1] > 0 ? 1 : 0), bz = z + (n[2] > 0 ? 1 : 0);
  const ao = [0, 0, 0, 0];
  const base = buf.count;
  const c = b * 6;
  for (let i = 0; i < 4; i++) {
    const [cu, cv] = CORNERS[i];
    const px = bx + u[0] * cu + v[0] * cv;
    let py = by + u[1] * cu + v[1] * cv;
    const pz = bz + u[2] * cu + v[2] * cv;
    // Occlusion ambiante : 2 côtés + coin autour du sommet, dans la couche devant la face
    let a = 3;
    if (!isWater) {
      const su = cu ? 1 : -1, sv = cv ? 1 : -1;
      const ox = x + n[0], oy = y + n[1], oz = z + n[2];
      const s1 = isOpaque(get(ox + u[0] * su, oy + u[1] * su, oz + u[2] * su)) ? 1 : 0;
      const s2 = isOpaque(get(ox + v[0] * sv, oy + v[1] * sv, oz + v[2] * sv)) ? 1 : 0;
      const cr = isOpaque(get(ox + u[0] * su + v[0] * sv, oy + u[1] * su + v[1] * sv, oz + u[2] * su + v[2] * sv)) ? 1 : 0;
      a = s1 && s2 ? 0 : 3 - (s1 + s2 + cr);
    } else if (n[1] === 1 || py === y + 1) {
      if (get(x, y + 1, z) !== B.WATER) py -= WATER_DROP;
    }
    ao[i] = a;
    buf.pos.push(px + wx0, py, pz + wz0);
    buf.nrm.push(n[0] * 127, n[1] * 127, n[2] * 127);
    // Dégradé spatial entre les 2 teintes du bloc + occlusion
    const t = gen.tint(px + wx0, pz + wz0);
    const k = AO_LEVELS[a];
    buf.col.push(
      (LINEAR[c] + (LINEAR[c + 3] - LINEAR[c]) * t) * k,
      (LINEAR[c + 1] + (LINEAR[c + 4] - LINEAR[c + 1]) * t) * k,
      (LINEAR[c + 2] + (LINEAR[c + 5] - LINEAR[c + 2]) * t) * k,
    );
  }
  // Retourne la diagonale du quad pour éviter l'anisotropie de l'AO
  if (ao[0] + ao[2] < ao[1] + ao[3]) buf.idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
  else buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  buf.count += 4;
}

// Extrait le cœur 16x16x64 (sans rembourrage) pour les collisions côté thread principal
export function coreBlocks(vol) {
  const out = new Uint8Array(CX * CZ * CY);
  for (let y = 0; y < CY; y++)
    for (let z = 0; z < CZ; z++)
      for (let x = 0; x < CX; x++)
        out[x + z * CX + y * CX * CZ] = vol[(x + PAD) + (z + PAD) * S + y * S * S];
  return out;
}
