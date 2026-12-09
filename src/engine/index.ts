import { promises as fs } from 'node:fs';
import { extname } from 'node:path';
import { engineFor, normalizeExt } from '../shared/routes';
import { ConvertError, type ConvertContext, type ConvertOptions } from './types';
import { convertImage } from './image';
import { convertMedia } from './media';
import { pdfToImages, imageToPdf } from './pdf';
import { convertDocument, officeToPdf } from './documents';

export type { ConvertContext, ConvertOptions, Tools } from './types';
export { ConvertError, CancelledError } from './types';

/**
 * Convertit un fichier vers une cible. Renvoie les chemins des fichiers créés.
 * Le fichier source n'est jamais modifié ; aucune sortie n'écrase un fichier existant.
 */
export async function convertFile(
  input: string,
  target: string,
  opts: ConvertOptions,
  ctx: ConvertContext,
): Promise<string[]> {
  const ext = normalizeExt(extname(input));
  const t = normalizeExt(target);
  const st = await fs.stat(input).catch(() => null);
  if (!st?.isFile()) throw new ConvertError('Fichier introuvable');

  const engine = engineFor(ext, t);
  if (!engine) throw new ConvertError(`Conversion non prise en charge : ${ext} → ${t}`);

  try {
    switch (engine) {
      case 'image':
        return await convertImage(input, t, opts, ctx);
      case 'media':
        return await convertMedia(input, t, opts, ctx);
      case 'pdf-raster':
        return await pdfToImages(input, t, opts, ctx);
      case 'pdf-make':
        return await imageToPdf(input, opts, ctx);
      case 'pandoc':
        return await convertDocument(input, t, ctx);
      case 'office':
        return await officeToPdf(input, ctx);
    }
  } catch (err) {
    // Un binaire absent se traduit en message clair plutôt qu'en « spawn ENOENT ».
    // Seul un échec de lancement du binaire lui-même (spawn) est traduit ; les autres erreurs ENOENT
    // (dossier temporaire absent, etc.) gardent leur message d'origine.
    const e = err as NodeJS.ErrnoException;
    const launched = e.code === 'ENOENT' && typeof e.path === 'string' && Object.values(ctx.tools).includes(e.path);
    if (launched) {
      throw new ConvertError(`Outil externe introuvable : ${e.path} (vérifiez resources/bin)`);
    }
    throw err;
  }
}
