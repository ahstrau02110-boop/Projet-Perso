// Moteur de conversion dans le navigateur. Aucun envoi réseau : tout se passe en mémoire locale.
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile } from '@ffmpeg/util';
import * as pdfjs from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument } from 'pdf-lib';
import { marked } from 'marked';
import TurndownService from 'turndown';
import mammoth from 'mammoth';
import { engineFor, extOf, type Quality } from './formats';

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface Options {
  quality: Quality;
  gifWidth: number;
  gifFps: number;
  pdfDpi: number;
}

export interface Output {
  name: string;
  blob: Blob;
}

export type Progress = (percent: number, message?: string) => void;

export class ConvertError extends Error {}

const BASE = new URL('./', location.href).href;

// ---- ffmpeg (chargé à la demande, ~32 Mo) ---------------------------------------

let ffPromise: Promise<FFmpeg> | null = null;
let ffProgress: Progress = () => undefined;

function getFfmpeg(): Promise<FFmpeg> {
  if (!ffPromise) {
    ffPromise = (async () => {
      const ff = new FFmpeg();
      ff.on('progress', ({ progress }) => ffProgress(Math.min(99, progress * 100)));
      await ff.load({
        coreURL: BASE + 'ffmpeg/ffmpeg-core.js',
        wasmURL: BASE + 'ffmpeg/ffmpeg-core.wasm',
        classWorkerURL: BASE + 'ffmpeg/worker.js',
      });
      return ff;
    })();
    ffPromise.catch(() => { ffPromise = null; });
  }
  return ffPromise;
}

const AUDIO_BITRATE = { high: '320k', medium: '192k', low: '128k' } as const;
const X264_CRF = { high: '18', medium: '23', low: '28' } as const;
const VP9_CRF = { high: '30', medium: '36', low: '42' } as const;

/** Arguments ffmpeg par cible : identiques à la version bureau. */
export function ffmpegArgs(target: string, o: Options): string[] {
  const ab = AUDIO_BITRATE[o.quality];
  const even = ['-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2'];
  switch (target) {
    case 'mp3': return ['-vn', '-c:a', 'libmp3lame', '-b:a', ab];
    case 'wav': return ['-vn', '-c:a', 'pcm_s16le'];
    case 'ogg': return ['-vn', '-c:a', 'libvorbis', '-b:a', ab];
    case 'flac': return ['-vn', '-c:a', 'flac'];
    case 'm4a': return ['-vn', '-c:a', 'aac', '-b:a', ab];
    case 'opus': return ['-vn', '-c:a', 'libopus', '-b:a', ab];
    case 'mp4': return [...even, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', X264_CRF[o.quality], '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart'];
    case 'mkv': return [...even, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', X264_CRF[o.quality], '-c:a', 'aac', '-b:a', '192k'];
    case 'webm': return ['-c:v', 'libvpx-vp9', '-crf', VP9_CRF[o.quality], '-b:v', '0', '-deadline', 'realtime', '-cpu-used', '8', '-c:a', 'libopus', '-b:a', '128k'];
    case 'gif': {
      const scale = o.gifWidth > 0 ? `scale=${o.gifWidth}:-2:flags=lanczos,` : '';
      return ['-an', '-vf', `fps=${o.gifFps},${scale}split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer`, '-loop', '0'];
    }
    default: throw new ConvertError(`Format non géré : ${target}`);
  }
}

async function runFfmpeg(input: File, inExt: string, target: string, o: Options, progress: Progress): Promise<Blob> {
  ffProgress = progress;
  progress(2, 'Chargement du moteur (première fois : quelques secondes)');
  const ff = await getFfmpeg();
  const inName = `in.${inExt || 'bin'}`;
  const outName = `out.${target}`;
  await ff.writeFile(inName, await fetchFile(input));
  try {
    const code = await ff.exec(['-hide_banner', '-nostdin', '-y', '-i', inName, ...ffmpegArgs(target, o), outName]);
    if (code !== 0) throw new ConvertError('ffmpeg n’a pas pu convertir ce fichier');
    const data = await ff.readFile(outName);
    if (typeof data === 'string' || data.byteLength === 0) throw new ConvertError('Conversion vide');
    progress(100);
    return new Blob([data.slice().buffer], { type: mimeFor(target) });
  } finally {
    await ff.deleteFile(inName).catch(() => undefined);
    await ff.deleteFile(outName).catch(() => undefined);
  }
}

function mimeFor(t: string): string {
  const m: Record<string, string> = {
    png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', bmp: 'image/bmp', ico: 'image/x-icon', gif: 'image/gif', pdf: 'application/pdf',
    mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', flac: 'audio/flac', m4a: 'audio/mp4', opus: 'audio/ogg',
    mp4: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska', md: 'text/markdown', html: 'text/html', txt: 'text/plain',
  };
  return m[t] ?? 'application/octet-stream';
}

// ---- Images (canvas + encodeurs maison pour BMP et ICO) ----------------------------

async function decodeBitmap(file: File, progress: Progress): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file);
  } catch {
    // TIFF et quelques autres formats ne sont pas lus par le navigateur : on passe par ffmpeg.
    progress(10, 'Décodage avec ffmpeg');
    const png = await runFfmpeg(file, extOf(file.name), 'png', { quality: 'high', gifWidth: 0, gifFps: 10, pdfDpi: 96 }, () => undefined)
      .catch(() => null);
    if (!png) throw new ConvertError('Image illisible ou non prise en charge');
    return createImageBitmap(png);
  }
}

function canvasOf(bmp: ImageBitmap, w = bmp.width, h = bmp.height, fill?: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  if (fill) { ctx.fillStyle = fill; ctx.fillRect(0, 0, w, h); }
  ctx.drawImage(bmp, 0, 0, w, h);
  return c;
}

function toBlob(c: HTMLCanvasElement, type: string, q?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new ConvertError(`Encodage ${type} impossible`))), type, q));
}

const CANVAS_QUALITY = { high: 0.92, medium: 0.8, low: 0.6 } as const;

/** BMP 24 bits, lignes du bas vers le haut (format standard lisible partout). */
export function encodeBmp(width: number, height: number, rgba: Uint8ClampedArray): Blob {
  const rowSize = Math.ceil((width * 3) / 4) * 4;
  const pixelBytes = rowSize * height;
  const buf = new ArrayBuffer(54 + pixelBytes);
  const v = new DataView(buf);
  const u8 = new Uint8Array(buf);
  v.setUint8(0, 0x42); v.setUint8(1, 0x4d); // "BM"
  v.setUint32(2, buf.byteLength, true);
  v.setUint32(10, 54, true);
  v.setUint32(14, 40, true);
  v.setInt32(18, width, true);
  v.setInt32(22, height, true);
  v.setUint16(26, 1, true);
  v.setUint16(28, 24, true);
  v.setUint32(34, pixelBytes, true);
  for (let y = 0; y < height; y++) {
    const srcRow = (height - 1 - y) * width * 4;
    const dstRow = 54 + y * rowSize;
    for (let x = 0; x < width; x++) {
      const s = srcRow + x * 4;
      const d = dstRow + x * 3;
      u8[d] = rgba[s + 2]; u8[d + 1] = rgba[s + 1]; u8[d + 2] = rgba[s];
    }
  }
  return new Blob([buf], { type: 'image/bmp' });
}

/** Conteneur ICO avec entrées PNG (Windows Vista et plus récent). */
export function buildIco(entries: { size: number; png: Uint8Array }[]): Blob {
  const n = entries.length;
  const header = new DataView(new ArrayBuffer(6 + 16 * n));
  header.setUint16(2, 1, true);
  header.setUint16(4, n, true);
  let offset = 6 + 16 * n;
  entries.forEach((e, i) => {
    const o = 6 + i * 16;
    const dim = e.size >= 256 ? 0 : e.size;
    header.setUint8(o, dim);
    header.setUint8(o + 1, dim);
    header.setUint16(o + 4, 1, true);
    header.setUint16(o + 6, 32, true);
    header.setUint32(o + 8, e.png.byteLength, true);
    header.setUint32(o + 12, offset, true);
    offset += e.png.byteLength;
  });
  return new Blob([header.buffer, ...entries.map((e) => e.png as BlobPart)], { type: 'image/x-icon' });
}

async function convertImage(file: File, target: string, o: Options, progress: Progress): Promise<Blob> {
  progress(10, 'Lecture de l’image');
  const bmp = await decodeBitmap(file, progress);
  progress(50, 'Conversion');
  const q = CANVAS_QUALITY[o.quality];
  if (target === 'png') return toBlob(canvasOf(bmp), 'image/png');
  if (target === 'jpg') return toBlob(canvasOf(bmp, undefined, undefined, '#ffffff'), 'image/jpeg', q);
  if (target === 'webp') return toBlob(canvasOf(bmp), 'image/webp', q);
  if (target === 'bmp') {
    const c = canvasOf(bmp);
    const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
    return encodeBmp(c.width, c.height, data.data);
  }
  if (target === 'ico') {
    const entries: { size: number; png: Uint8Array }[] = [];
    for (const size of [16, 32, 48, 256]) {
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const ctx = c.getContext('2d')!;
      const scale = Math.min(size / bmp.width, size / bmp.height);
      const w = bmp.width * scale, h = bmp.height * scale;
      ctx.drawImage(bmp, (size - w) / 2, (size - h) / 2, w, h);
      entries.push({ size, png: new Uint8Array(await (await toBlob(c, 'image/png')).arrayBuffer()) });
    }
    return buildIco(entries);
  }
  throw new ConvertError(`Format image non géré : ${target}`);
}

// ---- PDF -------------------------------------------------------------------------------

async function pdfToImages(file: File, target: string, o: Options, progress: Progress): Promise<Output[]> {
  progress(2, 'Ouverture du PDF');
  const data = new Uint8Array(await file.arrayBuffer());
  let doc: pdfjs.PDFDocumentProxy;
  try {
    doc = await pdfjs.getDocument({ data }).promise;
  } catch {
    throw new ConvertError('PDF illisible, corrompu ou protégé par mot de passe');
  }
  const base = baseOf(file.name);
  const outs: Output[] = [];
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const viewport = page.getViewport({ scale: o.pdfDpi / 72 });
      const c = document.createElement('canvas');
      c.width = Math.floor(viewport.width); c.height = Math.floor(viewport.height);
      const ctx = c.getContext('2d')!;
      if (target === 'jpg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height); }
      await page.render({ canvasContext: ctx, viewport, canvas: c }).promise;
      const blob = await toBlob(c, target === 'jpg' ? 'image/jpeg' : 'image/png', CANVAS_QUALITY[o.quality]);
      outs.push({ name: doc.numPages === 1 ? `${base}.${target}` : `${base}_p${i}.${target}`, blob });
      progress((i / doc.numPages) * 100, `Page ${i} / ${doc.numPages}`);
    }
  } finally {
    await doc.destroy();
  }
  return outs;
}

async function imageToPdf(file: File, progress: Progress): Promise<Blob> {
  progress(10, 'Lecture de l’image');
  const doc = await PDFDocument.create();
  let image;
  if (extOf(file.name) === 'jpg') {
    image = await doc.embedJpg(new Uint8Array(await file.arrayBuffer()));
  } else {
    const bmp = await decodeBitmap(file, progress);
    image = await doc.embedPng(new Uint8Array(await (await toBlob(canvasOf(bmp), 'image/png')).arrayBuffer()));
  }
  const W = 595.28, H = 841.89, M = 36;
  const page = doc.addPage([W, H]);
  const scale = Math.min((W - 2 * M) / image.width, (H - 2 * M) / image.height, 1);
  const w = image.width * scale, h = image.height * scale;
  page.drawImage(image, { x: (W - w) / 2, y: (H - h) / 2, width: w, height: h });
  progress(80, 'Création du PDF');
  return new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' });
}

// ---- Documents (texte, Markdown, HTML, DOCX) ----------------------------------------------

const turndown = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced' });

function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return (doc.body.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

async function convertDoc(file: File, target: string, progress: Progress): Promise<Blob> {
  progress(20, 'Conversion');
  const src = extOf(file.name);
  let html: string | null = null;
  let text: string | null = null;

  if (src === 'docx') {
    html = (await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() })).value;
  } else {
    text = await file.text();
  }

  let out: string;
  if (target === 'md') {
    out = src === 'md' || src === 'txt' ? (text ?? '') : turndown.turndown(html ?? text ?? '');
  } else if (target === 'html') {
    const body = src === 'md' || src === 'txt' ? ((await marked.parse(text ?? '')) as string) : (html ?? text ?? '');
    out = `<!DOCTYPE html>\n<html lang="fr"><head><meta charset="utf-8"><title>${escapeHtml(baseOf(file.name))}</title></head><body>\n${body}\n</body></html>\n`;
  } else if (target === 'txt') {
    out = src === 'md' || src === 'txt' ? (text ?? '') : htmlToText(html ?? text ?? '');
  } else {
    throw new ConvertError(`Conversion texte non gérée : ${src} → ${target}`);
  }
  progress(100);
  return new Blob([out], { type: mimeFor(target) + ';charset=utf-8' });
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
}

// ---- Point d'entrée ----------------------------------------------------------------------

export function baseOf(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? name;
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(0, dot) : base;
}

/** Convertit un fichier. Renvoie une ou plusieurs sorties (PDF multi-pages). */
export async function convertFile(file: File, target: string, o: Options, progress: Progress): Promise<Output[]> {
  const inExt = extOf(file.name);
  const engine = engineFor(file.name, target);
  if (!engine) throw new ConvertError(`Conversion non prise en charge : ${inExt} → ${target}`);
  const base = baseOf(file.name);

  switch (engine) {
    case 'image':
      return [{ name: `${base}.${target}`, blob: await convertImage(file, target, o, progress) }];
    case 'pdf-make':
      return [{ name: `${base}.pdf`, blob: await imageToPdf(file, progress) }];
    case 'pdf-raster':
      return pdfToImages(file, target, o, progress);
    case 'docs':
      return [{ name: `${base}.${target}`, blob: await convertDoc(file, target, progress) }];
    case 'media':
      return [{ name: `${base}.${target}`, blob: await runFfmpeg(file, inExt, target, o, progress) }];
  }
}
