// Types de blocs et palette pastel (deux teintes par bloc pour le dégradé spatial)
export const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, SAND: 4, SNOW: 5, WATER: 6, WOOD: 7,
  LEAVES: 8, BLOSSOM: 9, CACTUS: 10, SANDSTONE: 11, MINT: 12, PINE: 13,
};

// [teinte A, teinte B] en sRGB hexadécimal
export const BLOCK_COLORS = {
  [B.GRASS]: ['#b5e3a1', '#d0efb3'],
  [B.DIRT]: ['#e9cdb0', '#f0d8bf'],
  [B.STONE]: ['#cdc6dc', '#ddd6ea'],
  [B.SAND]: ['#f7e6bf', '#fdf1d6'],
  [B.SNOW]: ['#eaf3ff', '#d6e6ff'],
  [B.WATER]: ['#94d2ff', '#a9e0ff'],
  [B.WOOD]: ['#cfa785', '#dcb795'],
  [B.LEAVES]: ['#97dcb0', '#b2ebc6'],
  [B.BLOSSOM]: ['#ffc4da', '#ffd7e6'],
  [B.CACTUS]: ['#9fd39a', '#b4dfa8'],
  [B.SANDSTONE]: ['#efd6ab', '#f5e1bf'],
  [B.MINT]: ['#a3e2c4', '#c0efd8'],
  [B.PINE]: ['#94c6c0', '#a9d6cf'],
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
