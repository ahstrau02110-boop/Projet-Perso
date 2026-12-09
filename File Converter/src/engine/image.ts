import { promises as fs } from 'node:fs';
import { extname } from 'node:path';
import sharp from 'sharp';
import { normalizeExt, type Quality } from '../shared/routes';
import type { ConvertContext, ConvertOptions } from './types';
import { ConvertError } from './types';
import { baseNameOf, commitOutput, tempPathIn } from './output';
import { decodeToPng } from './media';

/** Qualité d'encodage JPG/WebP selon le réglage choisi. */
export function imageQuality(q: Quality): number {
  return q === 'high' ? 92 : q === 'medium' ? 80 : 60;
}

/**
 * sharp ne lit pas BMP ni ICO : on les décode d'abord en PNG temporaire via ffmpeg.
 * Renvoie un chemin lisible par sharp (le fichier source est toujours intact).
 */
export async function sharpReadablePath(input: string, ctx: ConvertContext): Promise<string> {
  const ext = normalizeExt(extname(input).slice(1));
  if (ext === 'bmp' || ext === 'ico') {
    return decodeToPng(input, ctx);
  }
  return input;
}

/**
 * Construit un fichier ICO (conteneur Windows) à partir de PNG.
 * Chaque entrée est un PNG complet : supporté par Windows Vista et plus récent.
 */
export function buildIco(entries: { size: number; png: Buffer }[]): Buffer {
  const count = entries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // réservé
  header.writeUInt16LE(1, 2); // type = icône
  header.writeUInt16LE(count, 4);

  const dir = Buffer.alloc(16 * count);
  let offset = 6 + 16 * count;
  entries.forEach((e, i) => {
    const o = i * 16;
    const dim = e.size >= 256 ? 0 : e.size; // 0 = 256 dans le format ICO
    dir.writeUInt8(dim, o);
    dir.writeUInt8(dim, o + 1);
    dir.writeUInt8(0, o + 2); // palette
    dir.writeUInt8(0, o + 3); // réservé
    dir.writeUInt16LE(1, o + 4); // plans
    dir.writeUInt16LE(32, o + 6); // bits par pixel
    dir.writeUInt32LE(e.png.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += e.png.length;
  });
  return Buffer.concat([header, dir, ...entries.map((e) => e.png)]);
}

const ICO_SIZES = [16, 32, 48, 256];

export async function convertImage(
  input: string,
  target: string,
  opts: ConvertOptions,
  ctx: ConvertContext,
): Promise<string[]> {
  const t = normalizeExt(target);
  const base = baseNameOf(input);
  ctx.progress(10, 'Lecture de l’image');
  const src = await sharpReadablePath(input, ctx);
  ctx.progress(40, 'Conversion');
  const q = imageQuality(opts.quality);
  const tmp = tempPathIn(ctx.outDir, t);

  try {
    if (t === 'ico') {
      const entries: { size: number; png: Buffer }[] = [];
      for (const size of ICO_SIZES) {
        const png = await sharp(src)
          .resize({ width: size, height: size, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
          .png()
          .toBuffer();
        entries.push({ size, png });
      }
      await fs.writeFile(tmp, buildIco(entries));
    } else {
      let pipe = sharp(src);
      if (t === 'jpg') pipe = pipe.flatten({ background: '#ffffff' }).jpeg({ quality: q, mozjpeg: true });
      else if (t === 'png') pipe = pipe.png({ compressionLevel: 9 });
      else if (t === 'webp') pipe = pipe.webp({ quality: q });
      else if (t === 'tiff') pipe = pipe.tiff({ compression: 'lzw' });
      else throw new ConvertError(`Format image non géré : ${t}`);
      await pipe.toFile(tmp);
    }
  } catch (err) {
    await fs.rm(tmp, { force: true }).catch(() => undefined);
    if (err instanceof ConvertError) throw err;
    throw new ConvertError(`Image illisible ou non prise en charge (${(err as Error).message})`);
  }

  ctx.progress(95, 'Finalisation');
  return [await commitOutput(tmp, ctx.outDir, base, t)];
}
