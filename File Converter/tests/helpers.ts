import { promises as fs } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import type { ConvertContext, ConvertOptions, Tools } from '../src/engine';

/** Binaires de test : ceux du PATH système (ou surchargés par variables d'environnement). */
export const tools: Tools = {
  ffmpeg: process.env['TEST_FFMPEG'] ?? 'ffmpeg',
  pandoc: process.env['TEST_PANDOC'] ?? 'pandoc',
  soffice: process.env['TEST_SOFFICE'] ?? 'soffice',
};

export const FIXTURES = resolve(__dirname, 'fixtures');
export const OUT_ROOT = resolve(__dirname, '.out');

export const defaultOptions: ConvertOptions = {
  quality: 'medium',
  gifWidth: 320,
  gifFps: 10,
  pdfDpi: 96,
};

/** Dossier de sortie propre à un test. */
export async function freshOutDir(name: string): Promise<string> {
  const dir = join(OUT_ROOT, name);
  await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

export function ctxFor(outDir: string, signal = new AbortController().signal): ConvertContext {
  return {
    tools,
    outDir,
    workDir: join(OUT_ROOT, '_work'),
    signal,
    progress: () => undefined,
  };
}

export async function sha256(path: string): Promise<string> {
  return createHash('sha256').update(await fs.readFile(path)).digest('hex');
}

/** Premiers octets d'un fichier, en texte (pour vérifier une signature de format). */
export async function magic(path: string, bytes = 12): Promise<Buffer> {
  const fh = await fs.open(path, 'r');
  try {
    const buf = Buffer.alloc(bytes);
    const { bytesRead } = await fh.read(buf, 0, bytes, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    await fh.close();
  }
}

/** Exécute ffmpeg/pandoc synchrone pour préparer les fixtures de test. */
export function sh(cmd: string, args: string[]): void {
  execFileSync(cmd, args, { stdio: 'ignore' });
}
