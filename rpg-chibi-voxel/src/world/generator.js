import { createNoise2D, hash2, rng } from './noise.js';
import { B } from './blocks.js';

export const CX = 16, CZ = 16, CY = 64;
export const SEA = 22;
export const BIOME = { PRAIRIE: 0, FOREST: 1, DESERT: 2, SNOW: 3 };
export const BIOME_NAMES = ['Prairie Douce', 'Forêt Menthe', 'Désert Crème', 'Neiges Bleutées'];

// Île compacte (mode roguelike) : 8x8 chunks, centre en (64, 64)
export const ISLAND = { chunks: 8, size: 128, center: 64 };

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Générateur déterministe : mêmes (seed, x, z) => même monde, côté worker comme côté thread principal
export function createGenerator(seed, opts = {}) {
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
    if (island) return islandColumn(x, z);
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

  /*
    ---------- Mode île ----------
    Biome unique tiré au sort, masque radial bruité (océan autour), arènes aplaties
    (points d'intérêt où auront lieu les vagues) reliées au plateau de départ central.
  */
  const island = opts.island ? makeIsland() : null;

  function rawIslandHeight(x, z, biome) {
    const cont = fbm(nCont, x, z, 3, 1 / 160);
    const det = fbm(nDet, x, z, 4, 1 / 40);
    if (biome === 0) return 26 + det * 4 + cont * 4;
    if (biome === 1) return 27 + det * 6 + cont * 4;
    if (biome === 2) return 25 + Math.abs(fbm(nDet, x + 500, z, 2, 1 / 26)) * 6 + cont * 3;
    const ridge = 1 - Math.abs(fbm(nRidge, x, z, 4, 1 / 70));
    return 28 + ridge * ridge * 16 + det * 3; // neige : petits pics
  }

  function makeIsland() {
    const r = rng(seed * 7 + 3);
    const biome = opts.biome ?? Math.floor(r() * 4);
    const c = ISLAND.center;
    const arenas = [{ x: c, z: c, r: 9, kind: 'start' }];
    const n = 5;
    const a0 = r() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i * Math.PI * 2) / n + (r() - 0.5) * 0.5;
      const d = 31 + r() * 8;
      arenas.push({ x: c + Math.cos(a) * d, z: c + Math.sin(a) * d, r: i === n - 1 ? 10.5 : 7 + r() * 1.5, kind: i === n - 1 ? 'boss' : 'arena' });
    }
    for (const a of arenas) a.level = Math.max(SEA + 2, Math.min(36, Math.round(rawIslandHeight(a.x, a.z, biome))));
    return { biome, arenas, name: islandName(r) };
  }

  function islandColumn(x, z) {
    const biome = island.biome;
    let h = rawIslandHeight(x, z, biome);
    // Masque d'île : distance au centre déformée par du bruit
    const dx = x - ISLAND.center, dz = z - ISLAND.center;
    const d = Math.sqrt(dx * dx + dz * dz) + fbm(nCont, x + 999, z, 2, 1 / 36) * 8;
    const m = smooth(58, 45, d);
    h = (SEA - 6) + (h - (SEA - 6)) * m;
    // Arènes : plateaux aplatis avec raccord en pente douce
    let flat = 0, arena = -1;
    for (let i = 0; i < island.arenas.length; i++) {
      const a = island.arenas[i];
      const ad = Math.hypot(x - a.x, z - a.z);
      const f = smooth(a.r + 7, a.r + 1, ad);
      if (f > 0) { h = h + (a.level - h) * f; if (f > flat) flat = f; }
      if (ad < a.r + 1) arena = i;
    }
    h = Math.max(3, Math.min(CY - 6, Math.floor(h)));
    return { h, biome, flat, arena };
  }

  return { seed, column, biomeWeights, tint, island };
}

// Nom d'île mignon et aléatoire (syllabes inventées)
const SYL = ['mo', 'chi', 'pa', 'lu', 'ri', 'na', 'ko', 'pi', 'su', 'ta', 'mi', 'po', 'ne', 'ka', 'lo'];
const KIND = ['Île', 'Atoll', 'Îlot', 'Récif'];
function islandName(r) {
  const w = () => SYL[Math.floor(r() * SYL.length)];
  const name = w() + w() + (r() < 0.5 ? w() : '');
  return `${KIND[Math.floor(r() * KIND.length)]} ${name[0].toUpperCase()}${name.slice(1)}`;
}

/*
  Remplit un volume rembourré (PAD blocs de chaque côté) pour qu'un chunk puisse être
  maillé sans connaître ses voisins : les bords sont recalculés de façon déterministe.
*/
export const PAD = 2; // 2 colonnes : le relief low-poly lisse sur un noyau 4x4
export const S = CX + PAD * 2;

export function fillVolume(gen, cx, cz, decor = null) {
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
  decorate(gen, vol, cx, cz, idx, decor);
  return vol;
}

// Décor : arbres ronds, cerisiers, cactus, sapins. Grille jitterée de cellules 6x6 (1 candidat max).
const CELL = 6;
const DENSITY = [0.22, 0.6, 0.3, 0.4];

/*
  decor (optionnel) reçoit la liste des objets de décor dont l'ancre est dans ce chunk,
  pour le rendu low-poly (les voxels restent posés pour les collisions).
*/
function decorate(gen, vol, cx, cz, idx, decor) {
  const ox = cx * CX - PAD, oz = cz * CZ - PAD;
  const mine = (x, z) => decor && x >= cx * CX && x < cx * CX + CX && z >= cz * CZ && z < cz * CZ + CZ;
  const add = (o) => { if (mine(Math.floor(o.x), Math.floor(o.z))) decor.push(o); };
  if (gen.island) pillars(gen, vol, ox, oz, idx, add);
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
      const { h, biome, flat = 0 } = gen.column(wx, wz);
      if (h <= SEA + 1 || r3 > DENSITY[biome] || flat > 0.05) continue;
      const y0 = h + 1;
      const r4 = hash2(wx, wz, gen.seed + 4);

      // Rochers (obstacles) en mode île
      if (gen.island && hash2(wx, wz, gen.seed + 5) < 0.18) {
        const rad = 1 + r4 * 0.9;
        const rock = B.ROCK;
        add({ t: 'rock', x: wx + 0.5, y: y0 + 0.3, z: wz + 0.5, s: rad, r: r4, biome });
        for (let dy = -1; dy <= 2; dy++)
          for (let dz = -2; dz <= 2; dz++)
            for (let dx = -2; dx <= 2; dx++)
              if (dx * dx + dz * dz + dy * dy * 1.4 <= rad * rad + 0.5) set(wx + dx, y0 + dy, wz + dz, rock, true);
        continue;
      }

      if (biome === 2) {
        // Cactus
        const th = 2 + Math.floor(r4 * 3);
        add({ t: 'cactus', x: wx + 0.5, y: y0, z: wz + 0.5, h: th, r: r4 });
        for (let y = 0; y < th; y++) set(wx, y0 + y, wz, B.CACTUS, true);
      } else if (biome === 3) {
        // Sapin en couches
        const th = 5 + Math.floor(r4 * 2);
        add({ t: 'pine', x: wx + 0.5, y: y0, z: wz + 0.5, h: th, r: r4 });
        for (let y = 0; y < th; y++) set(wx, y0 + y, wz, B.WOOD, true);
        const layers = [2, 2, 1, 1, 0];
        layers.forEach((rad, i) => {
          const y = y0 + 2 + i;
          for (let dz = -rad; dz <= rad; dz++)
            for (let dx = -rad; dx <= rad; dx++)
              if (Math.abs(dx) + Math.abs(dz) <= rad + 1 && (dx || dz || i === layers.length - 1)) set(wx + dx, y, wz + dz, B.PINE);
        });
        set(wx, y0 + 2 + layers.length, wz, B.PINE);
      } else if (biome === 0 && r4 < 0.45) {
        // Buisson
        add({ t: 'bush', x: wx + 0.5 + (r4 < 0.2 ? 0.5 : 0), y: y0, z: wz + 0.5, s: r4 < 0.2 ? 1.3 : 0.9, r: r4 });
        set(wx, y0, wz, B.LEAVES);
        if (r4 < 0.2) set(wx + 1, y0, wz, B.LEAVES);
      } else {
        // Arbre rond (menthe en forêt, cerisier rose en prairie)
        const leaf = biome === 0 || r4 < 0.12 ? B.BLOSSOM : B.LEAVES;
        const th = 4 + Math.floor(r4 * 2);
        add({ t: 'tree', x: wx + 0.5, y: y0, z: wz + 0.5, h: th, leaf: leaf === B.BLOSSOM ? 'blossom' : 'leaves', biome, r: r4 });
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

// Piliers autour des arènes : couverture et repères visuels
function pillars(gen, vol, ox, oz, idx, add) {
  const mat = B.PILLAR;
  for (const a of gen.island.arenas) {
    if (a.kind === 'start') continue;
    const n = a.kind === 'boss' ? 8 : 6;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + 0.3;
      const px = Math.floor(a.x + Math.cos(ang) * (a.r - 1.5));
      const pz = Math.floor(a.z + Math.sin(ang) * (a.r - 1.5));
      const lx = px - ox, lz = pz - oz;
      const top = a.kind === 'boss' ? 5 : 3 + (i % 2);
      add({ t: 'pillar', x: px + 0.5, y: a.level + 1, z: pz + 0.5, h: top, r: i / n });
      if (lx < 0 || lz < 0 || lx >= S || lz >= S) continue;
      for (let y = a.level + 1; y <= a.level + top; y++) vol[idx(lx, y, lz)] = mat;
    }
  }
}
