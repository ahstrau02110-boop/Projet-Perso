// Types de blocs et palette pastel (deux teintes par bloc pour le dégradé spatial)
export const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, SAND: 4, SNOW: 5, WATER: 6, WOOD: 7,
  LEAVES: 8, BLOSSOM: 9, CACTUS: 10, SANDSTONE: 11, MINT: 12, PINE: 13,
  ROCK: 14, PILLAR: 15, // décor (rochers, piliers d'arène)
};

// [teinte A, teinte B] en sRGB hexadécimal
export const BLOCK_COLORS = {
  [B.GRASS]: ['#7db85a', '#95c76c'],
  [B.DIRT]: ['#9b7656', '#a9825f'],
  [B.STONE]: ['#8e8a9a', '#a39faf'],
  [B.SAND]: ['#e3c48f', '#ecd4a6'],
  [B.SNOW]: ['#e9eff8', '#d9e3f2'],
  [B.WATER]: ['#4aa3d8', '#62b6e4'],
  [B.WOOD]: ['#cfa785', '#dcb795'],
  [B.LEAVES]: ['#97dcb0', '#b2ebc6'],
  [B.BLOSSOM]: ['#ffc4da', '#ffd7e6'],
  [B.CACTUS]: ['#9fd39a', '#b4dfa8'],
  [B.SANDSTONE]: ['#cfa977', '#d9b98a'],
  [B.MINT]: ['#5ea873', '#78b987'],
  [B.PINE]: ['#94c6c0', '#a9d6cf'],
  [B.ROCK]: ['#cdc6dc', '#ddd6ea'],
  [B.PILLAR]: ['#ddd6ea', '#ece6f5'],
};

export const isOpaque = (b) => b !== B.AIR && b !== B.WATER;
export const isSolid = isOpaque;

// Conversion sRGB -> linéaire (les couleurs de sommets sont interprétées en linéaire par three.js)
function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
function hexToLinear(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => srgbToLinear(v / 255));
}
// Table aplatie : LINEAR[b*6 .. b*6+5] = rgbA, rgbB
export const LINEAR = new Float32Array(16 * 6);
for (const [k, [a, b]] of Object.entries(BLOCK_COLORS)) {
  LINEAR.set([...hexToLinear(a), ...hexToLinear(b)], Number(k) * 6);
}

// Feuillage / décor : la caméra passe au travers (sinon elle se colle aux arbres)
const SOFT = new Set([B.LEAVES, B.BLOSSOM, B.PINE, B.WOOD, B.CACTUS]);
export const blocksCamera = (b) => isOpaque(b) && !SOFT.has(b);

// Décor solide pour les collisions (en rendu low-poly, le sol est un relief continu, pas des cubes)
const DECOR = new Set([B.WOOD, B.LEAVES, B.BLOSSOM, B.CACTUS, B.PINE, B.ROCK, B.PILLAR]);
export const isDecor = (b) => DECOR.has(b);
