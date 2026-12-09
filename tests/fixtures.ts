import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { FIXTURES, sh, tools } from './helpers';

/**
 * Génère les fichiers d'exemple (petits, pour tests rapides) dans tests/fixtures.
 * Idempotent : un fichier déjà présent n'est pas regénéré.
 */
export async function ensureFixtures(): Promise<Record<string, string>> {
  await fs.mkdir(FIXTURES, { recursive: true });
  const p = (name: string) => join(FIXTURES, name);
  const exists = (name: string) => fs.stat(p(name)).then(() => true, () => false);

  // Image source : dégradé RGBA avec zone transparente (teste aplatissement JPG et alpha PNG).
  if (!(await exists('exemple.png'))) {
    const w = 640, h = 400;
    const raw = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4;
        raw[o] = Math.round((x / w) * 255);
        raw[o + 1] = Math.round((y / h) * 255);
        raw[o + 2] = 160;
        raw[o + 3] = x > w * 0.8 && y < h * 0.2 ? 0 : 255;
      }
    }
    await sharp(raw, { raw: { width: w, height: h, channels: 4 } }).png().toFile(p('exemple.png'));
  }
  if (!(await exists('exemple.jpg'))) await sharp(p('exemple.png')).flatten({ background: '#fff' }).jpeg().toFile(p('exemple.jpg'));
  if (!(await exists('exemple.webp'))) await sharp(p('exemple.png')).webp().toFile(p('exemple.webp'));
  if (!(await exists('exemple.tiff'))) await sharp(p('exemple.png')).flatten({ background: '#fff' }).tiff().toFile(p('exemple.tiff'));

  if (!(await exists('exemple.bmp'))) sh(tools.ffmpeg, ['-y', '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=1', '-frames:v', '1', p('exemple.bmp')]);
  if (!(await exists('animation.gif'))) sh(tools.ffmpeg, ['-y', '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=10', '-t', '2', p('animation.gif')]);
  if (!(await exists('son.wav'))) sh(tools.ffmpeg, ['-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', p('son.wav')]);
  if (!(await exists('video.mp4'))) {
    sh(tools.ffmpeg, ['-y', '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=25', '-f', 'lavfi', '-i', 'sine=frequency=660:duration=3',
      '-t', '3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', p('video.mp4')]);
  }

  if (!(await exists('document-2-pages.pdf'))) {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    for (let i = 1; i <= 2; i++) {
      const page = doc.addPage([420, 595]);
      page.drawRectangle({ x: 40, y: 40, width: 340, height: 515, color: rgb(0.9, 0.95, 1) });
      page.drawText(`Page de test ${i}`, { x: 60, y: 500, size: 28, font, color: rgb(0.1, 0.2, 0.6) });
      page.drawText('Convertis - fichier d’exemple', { x: 60, y: 460, size: 14, font });
    }
    await fs.writeFile(p('document-2-pages.pdf'), await doc.save());
  }

  if (!(await exists('texte.md'))) {
    await fs.writeFile(p('texte.md'), [
      '# Titre de test',
      '',
      'Un paragraphe avec du **gras**, de l’_italique_ et des accents : éèàù.',
      '',
      '- premier point',
      '- deuxième point',
      '',
    ].join('\n'), 'utf8');
  }
  if (!(await exists('texte.docx'))) sh(tools.pandoc, [p('texte.md'), '-o', p('texte.docx')]);

  return {
    png: p('exemple.png'), jpg: p('exemple.jpg'), webp: p('exemple.webp'), tiff: p('exemple.tiff'),
    bmp: p('exemple.bmp'), gif: p('animation.gif'), wav: p('son.wav'), mp4: p('video.mp4'),
    pdf2: p('document-2-pages.pdf'), md: p('texte.md'), docx: p('texte.docx'),
  };
}
