import { describe, it, expect, beforeAll } from 'vitest';
import { promises as fs } from 'node:fs';
import { basename, join } from 'node:path';
import { convertFile, CancelledError, ConvertError } from '../src/engine';
import { engineFor, targetsFor, extOf } from '../src/shared/routes';
import { reserveOutput, tempPathIn } from '../src/engine/output';
import { buildIco } from '../src/engine/image';
import { ensureFixtures } from './fixtures';
import { ctxFor, defaultOptions, freshOutDir, magic, sha256 } from './helpers';

let F: Record<string, string>;
beforeAll(async () => {
  F = await ensureFixtures();
}, 180_000);

/** Convertit et renvoie les sorties (vérifie qu'il y en a au moins une). */
async function convert(input: string, target: string, outDir: string) {
  const outputs = await convertFile(input, target, defaultOptions, ctxFor(outDir));
  expect(outputs.length).toBeGreaterThan(0);
  for (const o of outputs) {
    const st = await fs.stat(o);
    expect(st.size).toBeGreaterThan(0);
  }
  return outputs;
}

async function listDir(dir: string): Promise<string[]> {
  return (await fs.readdir(dir)).sort();
}

describe('table de routage', () => {
  it('associe les bons moteurs', () => {
    expect(engineFor('png', 'jpg')).toBe('image');
    expect(engineFor('png', 'ico')).toBe('image');
    expect(engineFor('bmp', 'gif')).toBe('media');
    expect(engineFor('wav', 'mp3')).toBe('media');
    expect(engineFor('mp4', 'mp3')).toBe('media');
    expect(engineFor('mp3', 'mp4')).toBeNull(); // audio seul → vidéo : refusé
    expect(engineFor('pdf', 'png')).toBe('pdf-raster');
    expect(engineFor('png', 'pdf')).toBe('pdf-make');
    expect(engineFor('docx', 'pdf')).toBe('office');
    expect(engineFor('md', 'docx')).toBe('pandoc');
    expect(engineFor('md', 'pdf')).toBeNull();
    expect(engineFor('png', 'png')).toBeNull();
  });

  it('normalise les extensions et ne propose que des cibles valides', () => {
    expect(extOf('C:\\Dossier.v1\\Photo.JPEG')).toBe('jpg');
    expect(targetsFor('jpeg')).toContain('webp');
    expect(targetsFor('jpeg')).not.toContain('jpg');
    expect(targetsFor('exe')).toEqual([]);
  });
});

describe('sorties : jamais d’écrasement', () => {
  it('ajoute _1, _2 quand le nom existe déjà', async () => {
    const dir = await freshOutDir('collisions');
    const a = await reserveOutput(dir, 'rapport', 'pdf');
    const b = await reserveOutput(dir, 'rapport', 'pdf');
    const c = await reserveOutput(dir, 'rapport', 'pdf');
    expect(basename(a)).toBe('rapport.pdf');
    expect(basename(b)).toBe('rapport_1.pdf');
    expect(basename(c)).toBe('rapport_2.pdf');
    expect(tempPathIn(dir, 'pdf')).toMatch(/\.convertis-.*\.pdf$/);
  });

  it('convertir deux fois le même fichier crée une copie suffixée, l’original reste intact', async () => {
    const dir = await freshOutDir('deux-fois');
    const source = join(dir, 'source.png');
    await fs.copyFile(F['png'], source);
    const before = await sha256(source);

    const first = await convert(source, 'jpg', dir);
    const second = await convert(source, 'jpg', dir);
    expect(basename(first[0])).toBe('source.jpg');
    expect(basename(second[0])).toBe('source_1.jpg');
    expect(await sha256(source)).toBe(before);
  });

  it('ne laisse aucun fichier temporaire après une conversion réussie', async () => {
    const dir = await freshOutDir('propre');
    await convert(F['png'], 'webp', dir);
    const names = await listDir(dir);
    expect(names.some((n) => n.startsWith('.convertis-'))).toBe(false);
  });
});

describe('images (sharp + ffmpeg)', () => {
  it('PNG → JPG : signature JPEG', async () => {
    const out = await convert(F['png'], 'jpg', await freshOutDir('img-jpg'));
    expect((await magic(out[0], 3)).toString('hex')).toBe('ffd8ff');
  });
  it('PNG → WebP : signature RIFF/WEBP', async () => {
    const out = await convert(F['png'], 'webp', await freshOutDir('img-webp'));
    const m = (await magic(out[0], 12)).toString('ascii');
    expect(m.startsWith('RIFF')).toBe(true);
    expect(m.slice(8, 12)).toBe('WEBP');
  });
  it('PNG → TIFF : en-tête TIFF', async () => {
    const out = await convert(F['png'], 'tiff', await freshOutDir('img-tiff'));
    const m = (await magic(out[0], 4)).toString('hex');
    expect(['49492a00', '4d4d002a']).toContain(m);
  });
  it('JPG → PNG', async () => {
    const out = await convert(F['jpg'], 'png', await freshOutDir('jpg-png'));
    expect((await magic(out[0], 4)).toString('hex')).toBe('89504e47');
  });
  it('WebP → PNG', async () => {
    const out = await convert(F['webp'], 'png', await freshOutDir('webp-png'));
    expect((await magic(out[0], 4)).toString('hex')).toBe('89504e47');
  });
  it('BMP → PNG (décodage via ffmpeg, sharp ne lit pas le BMP)', async () => {
    const out = await convert(F['bmp'], 'png', await freshOutDir('bmp-png'));
    expect((await magic(out[0], 4)).toString('hex')).toBe('89504e47');
  });
  it('PNG → BMP (écriture via ffmpeg)', async () => {
    const out = await convert(F['png'], 'bmp', await freshOutDir('png-bmp'));
    expect((await magic(out[0], 2)).toString('ascii')).toBe('BM');
  });
  it('PNG → ICO : en-tête ICO et 4 tailles', async () => {
    const out = await convert(F['png'], 'ico', await freshOutDir('png-ico'));
    const head = await magic(out[0], 6);
    expect(head.readUInt16LE(2)).toBe(1); // type icône
    expect(head.readUInt16LE(4)).toBe(4); // 16, 32, 48, 256
  });
  it('ICO → PNG (aller-retour)', async () => {
    const dir = await freshOutDir('ico-roundtrip');
    const ico = join(dir, 'icone.ico');
    const png = await sharpPng();
    await fs.writeFile(ico, buildIco([{ size: 16, png }, { size: 32, png }]));
    const out = await convert(ico, 'png', dir);
    expect((await magic(out[0], 4)).toString('hex')).toBe('89504e47');
  });
  it('échec propre sur une image corrompue', async () => {
    const dir = await freshOutDir('corrompu');
    const bad = join(dir, 'casse.png');
    await fs.writeFile(bad, 'pas une image du tout');
    await expect(convertFile(bad, 'jpg', defaultOptions, ctxFor(dir))).rejects.toBeInstanceOf(ConvertError);
  });
});

describe('audio et vidéo (ffmpeg, avec progression)', () => {
  it('WAV → MP3', async () => {
    const out = await convert(F['wav'], 'mp3', await freshOutDir('wav-mp3'));
    const m = await magic(out[0], 3);
    expect(m.toString('ascii') === 'ID3' || m[0] === 0xff).toBe(true);
  });
  it('WAV → FLAC', async () => {
    const out = await convert(F['wav'], 'flac', await freshOutDir('wav-flac'));
    expect((await magic(out[0], 4)).toString('ascii')).toBe('fLaC');
  });
  it('WAV → OGG', async () => {
    const out = await convert(F['wav'], 'ogg', await freshOutDir('wav-ogg'));
    expect((await magic(out[0], 4)).toString('ascii')).toBe('OggS');
  });
  it('WAV → M4A', async () => {
    const out = await convert(F['wav'], 'm4a', await freshOutDir('wav-m4a'));
    expect((await magic(out[0], 12)).toString('ascii')).toContain('ftyp');
  });
  it('vidéo MP4 → MP3 (extraction audio)', async () => {
    const out = await convert(F['mp4'], 'mp3', await freshOutDir('mp4-mp3'));
    expect(out[0].endsWith('.mp3')).toBe(true);
  });
  it('vidéo MP4 → WebM (VP9 + Opus)', async () => {
    const out = await convert(F['mp4'], 'webm', await freshOutDir('mp4-webm'));
    expect((await magic(out[0], 4)).toString('hex')).toBe('1a45dfa3');
  }, 300_000);
  it('vidéo MP4 → GIF animé avec palette et largeur réglée', async () => {
    const out = await convert(F['mp4'], 'gif', await freshOutDir('mp4-gif'));
    expect((await magic(out[0], 6)).toString('ascii')).toMatch(/^GIF8[79]a$/);
  });
  it('GIF animé → MP4', async () => {
    const out = await convert(F['gif'], 'mp4', await freshOutDir('gif-mp4'));
    expect((await magic(out[0], 8)).toString('ascii')).toContain('ftyp');
  });
  it('progression : au moins un événement entre 0 et 100 pour une vidéo', async () => {
    const dir = await freshOutDir('progress');
    const seen: number[] = [];
    const ctx = { ...ctxFor(dir), progress: (p: number) => seen.push(p) };
    await convertFile(F['mp4'], 'mkv', { ...defaultOptions, quality: 'low' }, ctx);
    expect(seen.length).toBeGreaterThan(1);
    expect(Math.max(...seen)).toBeLessThanOrEqual(100);
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(0);
  }, 300_000);
});

describe('PDF', () => {
  it('PDF 2 pages → PNG : un fichier par page (_p1, _p2)', async () => {
    const dir = await freshOutDir('pdf-png');
    const out = await convert(F['pdf2'], 'png', dir);
    expect(out.map((p) => basename(p))).toEqual(['document-2-pages_p1.png', 'document-2-pages_p2.png']);
    expect((await magic(out[0], 4)).toString('hex')).toBe('89504e47');
  });
  it('PDF → JPG', async () => {
    const dir = await freshOutDir('pdf-jpg');
    const out = await convert(F['pdf2'], 'jpg', dir);
    expect((await magic(out[0], 3)).toString('hex')).toBe('ffd8ff');
  });
  it('PNG → PDF : signature %PDF', async () => {
    const out = await convert(F['png'], 'pdf', await freshOutDir('png-pdf'));
    expect((await magic(out[0], 4)).toString('ascii')).toBe('%PDF');
  });
  it('JPG → PDF (embarqué sans réencodage)', async () => {
    const out = await convert(F['jpg'], 'pdf', await freshOutDir('jpg-pdf'));
    expect((await magic(out[0], 4)).toString('ascii')).toBe('%PDF');
  });
});

describe('documents (pandoc et LibreOffice)', () => {
  it('Markdown → HTML autonome', async () => {
    const out = await convert(F['md'], 'html', await freshOutDir('md-html'));
    const text = await fs.readFile(out[0], 'utf8');
    expect(text.toLowerCase()).toContain('<!doctype html>');
    expect(text).toContain('Titre de test');
  });
  it('Markdown → DOCX (archive ZIP)', async () => {
    const out = await convert(F['md'], 'docx', await freshOutDir('md-docx'));
    expect((await magic(out[0], 2)).toString('ascii')).toBe('PK');
  });
  it('Markdown → EPUB et TXT et ODT et RTF', async () => {
    const dir = await freshOutDir('md-multi');
    expect((await magic(( await convert(F['md'], 'epub', dir))[0], 2)).toString('ascii')).toBe('PK');
    const txt = await convert(F['md'], 'txt', dir);
    const content = await fs.readFile(txt[0], 'utf8');
    expect(content).toContain('premier point');
    expect(content).not.toContain('**');
    expect((await magic(( await convert(F['md'], 'odt', dir))[0], 2)).toString('ascii')).toBe('PK');
    expect((await magic(( await convert(F['md'], 'rtf', dir))[0], 5)).toString('ascii')).toBe('{\\rtf');
  });
  it('DOCX → TXT (pandoc)', async () => {
    const out = await convert(F['docx'], 'txt', await freshOutDir('docx-txt'));
    expect(await fs.readFile(out[0], 'utf8')).toContain('deuxième point');
  });
  it('DOCX → PDF via LibreOffice', async () => {
    const out = await convert(F['docx'], 'pdf', await freshOutDir('docx-pdf'));
    expect((await magic(out[0], 4)).toString('ascii')).toBe('%PDF');
  }, 300_000);
});

describe('annulation', () => {
  it('une conversion annulée lève CancelledError et ne laisse aucun fichier', async () => {
    const dir = await freshOutDir('annulation');
    const ctrl = new AbortController();
    const pending = convertFile(F['mp4'], 'webm', defaultOptions, ctxFor(dir, ctrl.signal));
    setTimeout(() => ctrl.abort(), 400);
    await expect(pending).rejects.toBeInstanceOf(CancelledError);
    const names = await listDir(dir);
    expect(names.filter((n) => !n.startsWith('.convertis-'))).toEqual([]);
  }, 120_000);
});

describe('garde-fous', () => {
  it('refuse une paire non prise en charge', async () => {
    const dir = await freshOutDir('refus');
    await expect(convertFile(F['mp4'], 'png', defaultOptions, ctxFor(dir))).rejects.toThrow(/non prise en charge/);
  });
  it('refuse un chemin qui n’est pas un fichier', async () => {
    const dir = await freshOutDir('dossier');
    await expect(convertFile(dir, 'png', defaultOptions, ctxFor(dir))).rejects.toThrow(/introuvable/);
  });
});

/** PNG minimal (16x16) produit par sharp, pour les tests d'ICO. */
async function sharpPng(): Promise<Buffer> {
  const sharp = (await import('sharp')).default;
  return sharp({ create: { width: 16, height: 16, channels: 4, background: '#3b5bdb' } }).png().toBuffer();
}
