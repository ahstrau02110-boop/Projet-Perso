import { promises as fs } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mkdtemp } from 'node:fs/promises';
import { normalizeExt } from '../shared/routes';
import type { ConvertContext } from './types';
import { ConvertError } from './types';
import { baseNameOf, commitOutput, tempPathIn } from './output';
import { run, tailLines } from './process';

/** Format d'entrée pour pandoc (txt n'est pas un lecteur natif : on le lit comme du Markdown). */
const PANDOC_IN: Record<string, string> = {
  md: 'markdown', html: 'html', docx: 'docx', odt: 'odt', txt: 'markdown', epub: 'epub', rtf: 'rtf',
};
/** Format de sortie pour pandoc (txt = texte brut). */
const PANDOC_OUT: Record<string, string> = {
  md: 'markdown', html: 'html', docx: 'docx', odt: 'odt', txt: 'plain', epub: 'epub', rtf: 'rtf',
};

/** Document texte → autre document texte, via pandoc. */
export async function convertDocument(input: string, target: string, ctx: ConvertContext): Promise<string[]> {
  const src = normalizeExt(extname(input));
  const t = normalizeExt(target);
  const inFmt = PANDOC_IN[src];
  const outFmt = PANDOC_OUT[t];
  if (!inFmt || !outFmt) throw new ConvertError(`Conversion texte non gérée : ${src} → ${t}`);

  const base = baseNameOf(input);
  const tmp = tempPathIn(ctx.outDir, t);
  ctx.progress(20, 'Conversion (pandoc)');

  const args = [
    input,
    '-f', inFmt,
    '-t', outFmt,
    '--wrap=none',
    // Les images liées (ex. Markdown) sont cherchées à côté du document source.
    '--resource-path', dirname(input),
    '--metadata', `title=${base}`,
    '-o', tmp,
  ];
  // html et rtf sans --standalone donnent un fragment (pas d'en-tête {\rtf1 ou <!DOCTYPE>).
  if (t === 'html' || t === 'rtf') args.push('--standalone');

  const res = await run(ctx.tools.pandoc, args, { signal: ctx.signal, timeoutMs: 5 * 60_000 });
  if (res.code !== 0) {
    await fs.rm(tmp, { force: true }).catch(() => undefined);
    throw new ConvertError(`pandoc a échoué : ${tailLines(res.stderr)}`);
  }
  ctx.progress(90, 'Finalisation');
  return [await commitOutput(tmp, ctx.outDir, base, t)];
}

/**
 * Office (docx, xlsx, pptx, odt…) → PDF via LibreOffice en mode headless.
 * Profil utilisateur dédié dans le dossier temporaire : ne touche pas à une
 * éventuelle instance LibreOffice déjà ouverte.
 */
export async function officeToPdf(input: string, ctx: ConvertContext): Promise<string[]> {
  if (!ctx.tools.soffice) {
    throw new ConvertError('LibreOffice introuvable : ajoutez-le dans resources/bin/LibreOffice (voir README)');
  }
  const base = baseNameOf(input);
  await fs.mkdir(ctx.workDir, { recursive: true });
  const work = await mkdtemp(join(ctx.workDir, 'lo-'));
  const profile = join(ctx.workDir, 'lo-profile');
  await fs.mkdir(profile, { recursive: true });
  ctx.progress(10, 'Démarrage de LibreOffice');

  try {
    const args = [
      '--headless', '--norestore', '--nolockcheck', '--nodefault', '--nofirststartwizard',
      `-env:UserInstallation=${pathToFileURL(profile).href}`,
      '--convert-to', 'pdf',
      '--outdir', work,
      input,
    ];
    const res = await run(ctx.tools.soffice, args, { signal: ctx.signal, timeoutMs: 10 * 60_000 });
    const produced = join(work, `${base}.pdf`);
    const exists = await fs.stat(produced).then((s) => s.size > 0).catch(() => false);
    if (!exists) {
      throw new ConvertError(`LibreOffice n’a pas produit de PDF : ${tailLines(res.stderr || res.stdout) || 'erreur inconnue'}`);
    }
    ctx.progress(90, 'Finalisation');
    const tmp = tempPathIn(ctx.outDir, 'pdf');
    await fs.copyFile(produced, tmp);
    return [await commitOutput(tmp, ctx.outDir, base, 'pdf')];
  } finally {
    await fs.rm(work, { recursive: true, force: true }).catch(() => undefined);
  }
}
