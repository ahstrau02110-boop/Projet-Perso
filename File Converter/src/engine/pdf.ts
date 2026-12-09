import { promises as fs } from 'node:fs';
import { extname } from 'node:path';
import { PDFiumLibrary } from '@hyzyla/pdfium';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { normalizeExt } from '../shared/routes';
import type { ConvertContext, ConvertOptions } from './types';
import { CancelledError, ConvertError } from './types';
import { baseNameOf, commitOutput, tempPathIn } from './output';
import { imageQuality, sharpReadablePath } from './image';

/** Format A4 en points (1 pt = 1/72 pouce). */
const A4_W = 595.28;
const A4_H = 841.89;
const MARGIN = 36;

function checkAbort(ctx: ConvertContext): void {
  if (ctx.signal.aborted) throw new CancelledError();
}

/**
 * PDF → PNG ou JPG, une image par page (rendu pdfium, 100 % local).
 * 1 page : `nom.png` ; plusieurs pages : `nom_p1.png`, `nom_p2.png`…
 */
export async function pdfToImages(
  input: string,
  target: string,
  opts: ConvertOptions,
  ctx: ConvertContext,
): Promise<string[]> {
  const t = normalizeExt(target);
  const base = baseNameOf(input);
  ctx.progress(2, 'Ouverture du PDF');
  const bytes = new Uint8Array(await fs.readFile(input));

  const lib = await PDFiumLibrary.init();
  let doc: Awaited<ReturnType<PDFiumLibrary['loadDocument']>> | undefined;
  const outputs: string[] = [];
  try {
    try {
      doc = await lib.loadDocument(bytes);
    } catch {
      throw new ConvertError('PDF illisible, corrompu ou protégé par mot de passe');
    }
    const count = doc.getPageCount();
    if (count === 0) throw new ConvertError('Le PDF ne contient aucune page');

    for (let i = 0; i < count; i++) {
      checkAbort(ctx);
      const page = doc.getPage(i);
      const rendered = await page.render({
        scale: opts.pdfDpi / 72,
        render: 'bitmap',
        colorSpace: 'RGBA',
        transparent: false,
      });
      const raw = Buffer.from(rendered.data.buffer, rendered.data.byteOffset, rendered.data.byteLength);
      const pipe = sharp(raw, { raw: { width: rendered.width, height: rendered.height, channels: 4 } })
        .flatten({ background: '#ffffff' });

      const tmp = tempPathIn(ctx.outDir, t);
      if (t === 'jpg') await pipe.jpeg({ quality: imageQuality(opts.quality), mozjpeg: true }).toFile(tmp);
      else await pipe.png({ compressionLevel: 6 }).toFile(tmp);

      const name = count === 1 ? base : `${base}_p${i + 1}`;
      outputs.push(await commitOutput(tmp, ctx.outDir, name, t));
      ctx.progress(((i + 1) / count) * 100, `Page ${i + 1} / ${count}`);
    }
  } finally {
    doc?.destroy();
    lib.destroy();
  }
  return outputs;
}

/**
 * Image → PDF : une image par PDF, centrée sur une page A4 et réduite si besoin
 * (jamais agrandie). Les formats non lus par pdf-lib passent d'abord en PNG.
 */
export async function imageToPdf(
  input: string,
  _opts: ConvertOptions,
  ctx: ConvertContext,
): Promise<string[]> {
  const ext = normalizeExt(extname(input));
  const base = baseNameOf(input);
  ctx.progress(10, 'Lecture de l’image');

  const doc = await PDFDocument.create();
  let image;
  try {
    if (ext === 'jpg') {
      image = await doc.embedJpg(await fs.readFile(input));
    } else {
      const src = await sharpReadablePath(input, ctx);
      const png = await sharp(src).png().toBuffer();
      image = await doc.embedPng(png);
    }
  } catch (err) {
    if (err instanceof CancelledError) throw err;
    throw new ConvertError(`Image illisible ou non prise en charge (${(err as Error).message})`);
  }

  checkAbort(ctx);
  const page = doc.addPage([A4_W, A4_H]);
  const maxW = A4_W - 2 * MARGIN;
  const maxH = A4_H - 2 * MARGIN;
  const scale = Math.min(maxW / image.width, maxH / image.height, 1);
  const w = image.width * scale;
  const h = image.height * scale;
  page.drawImage(image, { x: (A4_W - w) / 2, y: (A4_H - h) / 2, width: w, height: h });

  ctx.progress(70, 'Création du PDF');
  const tmp = tempPathIn(ctx.outDir, 'pdf');
  await fs.writeFile(tmp, await doc.save());
  return [await commitOutput(tmp, ctx.outDir, base, 'pdf')];
}
