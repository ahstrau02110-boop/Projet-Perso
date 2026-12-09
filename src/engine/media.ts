import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { normalizeExt, type Quality } from '../shared/routes';
import type { ConvertContext, ConvertOptions } from './types';
import { ConvertError } from './types';
import { baseNameOf, commitOutput, tempPathIn } from './output';
import { run, tailLines } from './process';

const AUDIO_BITRATE: Record<Quality, string> = { high: '320k', medium: '192k', low: '128k' };
const X264_CRF: Record<Quality, string> = { high: '18', medium: '23', low: '28' };
const VP9_CRF: Record<Quality, string> = { high: '30', medium: '36', low: '42' };

/** Filtre GIF : palette optimisée (qualité bien meilleure qu'un GIF brut). */
export function gifFilter(opts: Pick<ConvertOptions, 'gifWidth' | 'gifFps'>): string {
  const scale = opts.gifWidth > 0 ? `scale=${opts.gifWidth}:-2:flags=lanczos,` : '';
  return `fps=${opts.gifFps},${scale}split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer`;
}

/**
 * Arguments de sortie ffmpeg pour une cible (après -i, avant le chemin de sortie).
 * Fonction pure : testable sans lancer ffmpeg.
 */
export function ffmpegOutputArgs(target: string, opts: ConvertOptions): string[] {
  const t = normalizeExt(target);
  const ab = AUDIO_BITRATE[opts.quality];
  // Dimensions paires exigées par H.264 / yuv420p.
  const evenScale = ['-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2'];
  switch (t) {
    case 'mp3':
      return ['-vn', '-c:a', 'libmp3lame', '-b:a', ab];
    case 'wav':
      return ['-vn', '-c:a', 'pcm_s16le'];
    case 'ogg':
      return ['-vn', '-c:a', 'libvorbis', '-b:a', ab];
    case 'flac':
      return ['-vn', '-c:a', 'flac'];
    case 'm4a':
      return ['-vn', '-c:a', 'aac', '-b:a', ab];
    case 'opus':
      return ['-vn', '-c:a', 'libopus', '-b:a', ab];
    case 'mp4':
      return [...evenScale, '-c:v', 'libx264', '-preset', 'medium', '-crf', X264_CRF[opts.quality],
        '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart'];
    case 'mkv':
      return [...evenScale, '-c:v', 'libx264', '-preset', 'medium', '-crf', X264_CRF[opts.quality],
        '-c:a', 'aac', '-b:a', '192k'];
    case 'webm':
      return ['-c:v', 'libvpx-vp9', '-crf', VP9_CRF[opts.quality], '-b:v', '0', '-deadline', 'good',
        '-cpu-used', '5', '-row-mt', '1', '-c:a', 'libopus', '-b:a', '128k'];
    case 'gif':
      return ['-an', '-vf', gifFilter(opts), '-loop', '0'];
    case 'bmp':
      return ['-an', '-frames:v', '1'];
    default:
      throw new ConvertError(`Format média non géré : ${t}`);
  }
}

/** Décode la première image d'un fichier en PNG temporaire (BMP/ICO → sharp). */
export async function decodeToPng(input: string, ctx: ConvertContext): Promise<string> {
  await fs.mkdir(ctx.workDir, { recursive: true });
  const out = join(ctx.workDir, `${randomUUID()}.png`);
  const res = await run(ctx.tools.ffmpeg, ['-hide_banner', '-nostdin', '-y', '-i', input, '-frames:v', '1', out], {
    signal: ctx.signal,
  });
  if (res.code !== 0) throw new ConvertError(`Image illisible : ${tailLines(res.stderr)}`);
  return out;
}

/** Durée en secondes depuis le journal ffmpeg ("Duration: 00:01:23.45"), 0 si inconnue. */
export function parseDuration(log: string): number {
  const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(log);
  if (!m) return 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

export async function convertMedia(
  input: string,
  target: string,
  opts: ConvertOptions,
  ctx: ConvertContext,
): Promise<string[]> {
  const t = normalizeExt(target);
  const base = baseNameOf(input);
  const tmp = tempPathIn(ctx.outDir, t);
  let log = '';
  let duration = 0;
  ctx.progress(0, 'Démarrage de ffmpeg');

  const args = [
    '-hide_banner', '-nostdin', '-y', '-i', input,
    ...ffmpegOutputArgs(t, opts),
    '-progress', 'pipe:1', '-nostats',
    tmp,
  ];

  const res = await run(ctx.tools.ffmpeg, args, {
    signal: ctx.signal,
    onStderr: (chunk) => {
      if (log.length < 50_000) log += chunk;
      if (!duration) duration = parseDuration(log);
    },
    onStdout: (chunk) => {
      if (!duration) return;
      for (const line of chunk.split('\n')) {
        // ffmpeg écrit des microsecondes sous les clés out_time_us et out_time_ms.
        const m = /^out_time_(?:us|ms)=(-?\d+)/.exec(line.trim());
        if (m) ctx.progress(Math.min(99, (Number(m[1]) / 1e6 / duration) * 100));
      }
    },
  }).catch(async (err) => {
    await fs.rm(tmp, { force: true }).catch(() => undefined);
    throw err;
  });

  if (res.code !== 0) {
    await fs.rm(tmp, { force: true }).catch(() => undefined);
    throw new ConvertError(`ffmpeg a échoué : ${tailLines(res.stderr || log)}`);
  }
  const st = await fs.stat(tmp).catch(() => null);
  if (!st || st.size === 0) {
    await fs.rm(tmp, { force: true }).catch(() => undefined);
    throw new ConvertError('Conversion vide : le fichier source ne contient pas le flux attendu');
  }

  ctx.progress(99, 'Finalisation');
  return [await commitOutput(tmp, ctx.outDir, base, t)];
}
