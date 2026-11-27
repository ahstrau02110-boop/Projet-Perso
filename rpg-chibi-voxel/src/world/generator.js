import { createNoise2D, hash2 } from './noise.js';
import { B } from './blocks.js';

export const CX = 16, CZ = 16, CY = 64;
export const SEA = 22;
export const BIOME = { PRAIRIE: 0, FOREST: 1, DESERT: 2, SNOW: 3 };
export const BIOME_NAMES = ['Prairie Douce', 'Forêt Menthe', 'Désert Crème', 'Neiges Bleutées'];

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Générateur déterministe : mêmes (seed, x, z) => même monde, côté worker comme côté thread principal
export function createGenerator(seed) {
  const nTemp = createNoise2D(seed + 11);
  const nHum = createNoise2D(seed + 23);
  const nCont = createNoise2D(seed + 37);
  const nDet = createNoise2D(seed + 41);
  const nRidge = createNoise2D(seed + 53);
  const nTint = createNoise2D(seed + 67);

  function fbm(n, x, z, oct, freq) {
    let sum = 0, amp = 1, norm = 0;
    for (let i = 0; i < oct; i++) {
      sum += n(x * freq, z * freq) * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return sum / norm;
  }

  // Poids lissés des 4 biomes selon température / humidité (transitions douces, sans falaise)
  function biomeWeights(x, z, out = [0, 0, 0, 0]) {
    const t = fbm(nTemp, x, z, 2, 1 / 480);
    const h = fbm(nHum, x, z, 2, 1 / 400);
    const snow = smooth(-0.18, -0.34, t);
    const desert = smooth(0.18, 0.34, t) * smooth(0.12, -0.05, h);
    const forest = smooth(0.02, 0.2, h) * (1 - snow) * (1 - desert);
    const prairie = Math.max(0, 1 - snow - desert - forest);
    const s = snow + desert + forest + prairie;
    out[0] = prairie / s; out[1] = forest / s; out[2] = desert / s; out[3] = snow / s;
    return out;
  }

  const W = [0, 0, 0, 0];
  // Hauteur du terrain et biome dominant d'une colonne
  function column(x, z) {
    const w = biomeWeights(x, z, W);
    const cont = fbm(nCont, x, z, 3, 1 / 300);
    const det = fbm(nDet, x, z, 4, 1 / 52);
    const ridge = 1 - Math.abs(fbm(nRidge, x, z, 4, 1 / 110));
    const hp = 26 + det * 5;
    const hf = 27 + det * 8;
    const hd = 24.5 + Math.abs(fbm(nDet, x + 500, z, 2, 1 / 34)) * 7; // dunes
    const hs = 29 + ridge * ridge * 26 + det * 4; // montagnes
    let h = w[0] * hp + w[1] * hf + w[2] * hd + w[3] * hs + cont * 9;
    h = Math.max(3, Math.min(CY - 6, Math.floor(h)));
    let biome = 0;
    for (let i = 1; i < 4; i++) if (w[i] > w[biome]) biome = i;
    return { h, biome };
  }

  // Facteur de dégradé basse fréquence [0, 1] (variation douce des teintes dans un biome)
  function tint(x, z) {
    return 0.5 + 0.5 * nTint(x / 70, z / 70);
  }

  return { seed, column, biomeWeights, tint };
}

/*
  Remplit un volume rembourré (PAD blocs de chaque côté) pour qu'un chunk puisse être
  maillé sans connaître ses voisins : les bords sont recalculés de façon déterministe.
*/
export const PAD = 1;
export const S = CX + PAD * 2;

export function fillVolume(gen, cx, cz) {
  const vol = new Uint8Array(S * S * CY);
  const ox = cx * CX - PAD, oz = cz * CZ - PAD;
  const idx = (x, y, z) => x + z * S + y * S * S;

  for (let lz = 0; lz < S; lz++) {
    for (let lx = 0; lx < S; lx++) {
      const wx = ox + lx, wz = oz + lz;
      const { h, biome } = gen.column(wx, wz);
      const beach = h <= SEA + 1 && biome !== 3;
      const top = beach ? B.SAND
        : biome === 0 ? B.GRASS : biome === 1 ? B.MINT : biome === 2 ? B.SAND : B.SNOW;
      const under = biome === 2 || beach ? B.SANDSTONE : biome === 3 ? B.SNOW : B.DIRT;
      for (let y = 0; y < CY; y++) {
        let b = B.AIR;
        if (y < h - 3) b = B.STONE;
        else if (y < h) b = under;
        else if (y === h) b = h < SEA ? (biome === 3 ? B.STONE : B.SAND) : top;
        else if (y <= SEA) b = B.WATER;
        // Pics enneigés : la roche affleure sur les pentes hautes
        if (biome === 3 && y === h && h > 50) b = B.STONE;
        vol[idx(lx, y, lz)] = b;
      }
    }
  }
  decorate(gen, vol, cx, cz, idx);
  return vol;
}

// Décor : arbres ronds, cerisiers, cactus, sapins. Grille jitterée de cellules 6x6 (1 candidat max).
const CELL = 6;
const DENSITY = [0.22, 0.6, 0.3, 0.4];

function decorate(gen, vol, cx, cz, idx) {
  const ox = cx * CX - PAD, oz = cz * CZ - PAD;
  const R = 3; // rayon max d'un arbre
  const gx0 = Math.floor((ox - R) / CELL), gx1 = Math.floor((ox + S + R) / CELL);
  const gz0 = Math.floor((oz - R) / CELL), gz1 = Math.floor((oz + S + R) / CELL);

  const set = (wx, y, wz, b, force = false) => {
    const lx = wx - ox, lz = wz - oz;
    if (lx < 0 || lz < 0 || lx >= S || lz >= S || y < 0 || y >= CY) return;
    const i = idx(lx, y, lz);
    if (force || vol[i] === B.AIR) vol[i] = b;
  };

  for (let gz = gz0; gz <= gz1; gz++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      const r1 = hash2(gx, gz, gen.seed + 1);
      const r2 = hash2(gx, gz, gen.seed + 2);
      const r3 = hash2(gx, gz, gen.seed + 3);
      const wx = gx * CELL + 1 + Math.floor(r1 * (CELL - 2));
      const wz = gz * CELL + 1 + Math.floor(r2 * (CELL - 2));
      const { h, biome } = gen.column(wx, wz);
      if (h <= SEA + 1 || r3 > DENSITY[biome]) continue;
      const y0 = h + 1;
      const r4 = hash2(wx, wz, gen.seed + 4);

      if (biome === 2) {
        // Cactus
        const th = 2 + Math.floor(r4 * 3);
        for (let y = 0; y < th; y++) set(wx, y0 + y, wz, B.CACTUS, true);
      } else if (biome === 3) {
        // Sapin en couches
        const th = 5 + Math.floor(r4 * 2);
        for (let y = 0; y < th; y++) set(wx, y0 + y, wz, B.WOOD, true);
        const layers = [2, 2, 1, 1, 0];
        layers.forEach((rad, i) => {
          const y = y0 + 2 + i;
          for (let dz = -rad; dz <= rad; dz++)
            for (let dx = -rad; dx <= rad; dx++)
              if (Math.abs(dx) + Math.abs(dz) <= rad + 1 && (dx || dz || i === layers.length - 1)) set(wx + dx, y, wz + dz, B.PINE);
        });
        set(wx, y0 + 2 + layers.length, wz, B.SNOW);
      } else if (biome === 0 && r4 < 0.45) {
        // Buisson
        set(wx, y0, wz, B.LEAVES);
        if (r4 < 0.2) set(wx + 1, y0, wz, B.LEAVES);
      } else {
        // Arbre rond (menthe en forêt, cerisier rose en prairie)
        const leaf = biome === 0 || r4 < 0.12 ? B.BLOSSOM : B.LEAVES;
        const th = 4 + Math.floor(r4 * 2);
        for (let y = 0; y < th; y++) set(wx, y0 + y, wz, B.WOOD, true);
        const cy = y0 + th;
        for (let dy = -1; dy <= 2; dy++)
          for (let dz = -2; dz <= 2; dz++)
            for (let dx = -2; dx <= 2; dx++) {
              const d = dx * dx + dz * dz + (dy - 0.3) * (dy - 0.3) * 1.6;
              if (d <= 5.2) set(wx + dx, cy + dy, wz + dz, leaf);
            }
      }
    }
  }
}
