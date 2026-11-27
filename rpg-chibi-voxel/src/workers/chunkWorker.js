import { createGenerator, fillVolume } from '../world/generator.js';
import { meshVolume, coreBlocks } from '../world/mesher.js';

// Worker : génère + maille un chunk, renvoie les buffers en transfert (zéro copie)
let gen = null;
self.onmessage = (e) => {
  const { seed, cx, cz, opts } = e.data;
  const key = seed + JSON.stringify(opts || {});
  if (!gen || gen.key !== key) { gen = createGenerator(seed, opts); gen.key = key; }
  const vol = fillVolume(gen, cx, cz);
  const mesh = meshVolume(gen, vol, cx, cz);
  const blocks = coreBlocks(vol);
  const transfer = [blocks.buffer];
  for (const part of [mesh.solid, mesh.water]) for (const k in part) transfer.push(part[k].buffer);
  self.postMessage({ cx, cz, blocks, mesh }, transfer);
};
