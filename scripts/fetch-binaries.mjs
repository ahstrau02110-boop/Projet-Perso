// Télécharge les binaires Windows embarqués (ffmpeg.exe, pandoc.exe) dans resources/bin.
// Versions épinglées ; à lancer une fois : npm run fetch-bin
// LibreOffice portable est volumineux : à placer à la main dans resources/bin/LibreOffice (voir README).
import { createWriteStream, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import AdmZip from 'adm-zip';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const binDir = join(root, 'resources', 'bin');

const PANDOC = '3.8.3';
const TARGETS = [
  {
    name: 'ffmpeg.exe',
    url: 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip',
    entry: /(^|\/)bin\/ffmpeg\.exe$/,
  },
  {
    name: 'pandoc.exe',
    url: `https://github.com/jgm/pandoc/releases/download/${PANDOC}/pandoc-${PANDOC}-windows-x86_64.zip`,
    entry: /(^|\/)pandoc\.exe$/,
  },
];

mkdirSync(binDir, { recursive: true });

for (const t of TARGETS) {
  const dest = join(binDir, t.name);
  if (existsSync(dest)) {
    console.log(`✓ ${t.name} déjà présent, ignoré`);
    continue;
  }
  const zipPath = join(tmpdir(), `convertis-${randomUUID()}.zip`);
  console.log(`↓ ${t.url}`);
  const res = await fetch(t.url, { redirect: 'follow' });
  if (!res.ok || !res.body) throw new Error(`Téléchargement échoué (${res.status}) : ${t.url}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(zipPath));

  const zip = new AdmZip(zipPath);
  const entry = zip.getEntries().find((e) => !e.isDirectory && t.entry.test(e.entryName));
  if (!entry) throw new Error(`${t.name} introuvable dans l’archive`);
  writeFileSync(dest, entry.getData());
  rmSync(zipPath, { force: true });
  console.log(`✓ ${t.name} → ${dest}`);
}
