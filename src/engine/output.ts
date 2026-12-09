import { promises as fs } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { randomUUID } from 'node:crypto';

/**
 * Réserve un nom de sortie inexistant : `base.ext`, puis `base_1.ext`, `base_2.ext`…
 * Le fichier vide est créé avec le drapeau 'wx' (échoue s'il existe déjà), donc
 * deux conversions ne peuvent jamais viser le même nom, et rien n'est écrasé.
 */
export async function reserveOutput(outDir: string, base: string, ext: string): Promise<string> {
  for (let i = 0; i < 10_000; i++) {
    const name = i === 0 ? `${base}.${ext}` : `${base}_${i}.${ext}`;
    const full = join(outDir, name);
    try {
      const handle = await fs.open(full, 'wx');
      await handle.close();
      return full;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
    }
  }
  throw new Error('Impossible de trouver un nom de fichier libre');
}

/** Chemin temporaire dans le dossier de sortie (même volume → renommage atomique). */
export function tempPathIn(dir: string, ext: string): string {
  return join(dir, `.convertis-${randomUUID()}.${ext}`);
}

/** Place un fichier temporaire terminé à l'emplacement réservé. */
export async function commitOutput(tmp: string, outDir: string, base: string, ext: string): Promise<string> {
  const dest = await reserveOutput(outDir, base, ext);
  try {
    await fs.rename(tmp, dest);
  } catch (err) {
    await discard(dest);
    throw err;
  }
  return dest;
}

/** Supprime silencieusement un fichier (temporaire ou réservé non utilisé). */
export async function discard(path: string | undefined): Promise<void> {
  if (!path) return;
  await fs.rm(path, { force: true }).catch(() => undefined);
}

/** Nom de base sans extension : "photo.final.png" → "photo.final". */
export function baseNameOf(input: string): string {
  return basename(input, extname(input));
}
