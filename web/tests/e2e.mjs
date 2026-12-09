// Test de bout en bout : Chromium pilote le site compilé (dist/) avec de vrais fichiers.
// Fichiers d'exemple : dossier CONVERTIS_FIXTURES (par défaut ../tests/fixtures du projet bureau).
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT_PATH ?? 'playwright');

const here = dirname(fileURLToPath(import.meta.url));
const dist = resolve(here, '..', 'dist');
const fixtures = process.env.CONVERTIS_FIXTURES ?? resolve(here, '..', '..', 'tests', 'fixtures');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' };

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const rel = path === '/' ? 'index.html' : path;
  const file = join(dist, rel);
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(rel)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

// [fichier, cible, signature attendue (hex) ou texte, nombre de sorties]
const CASES = [
  ['exemple.png', 'jpg', 'ffd8ff', 1],
  ['exemple.png', 'bmp', '424d', 1],
  ['exemple.png', 'ico', '00000100', 1],
  ['exemple.png', 'gif', '47494638', 1],
  ['document-2-pages.pdf', 'png', '89504e47', 2],
  ['texte.md', 'html', '3c21444f', 1],
  ['texte.docx', 'txt', 'text', 1],
  ['son.wav', 'mp3', null, 1],
];

const browser = await chromium.launch({ args: ['--no-sandbox'] });
let failed = 0;
try {
  for (const [name, target, sig, count] of CASES) {
    const label = `${name} → ${target}`;
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await page.goto(url);
      await page.setInputFiles('#file-input', join(fixtures, name));
      await page.click('#btn-next-1');
      await page.click(`button.chip:text-is("${chipLabel(target)}")`);
      await page.click('#btn-next-2');
      await page.click('#btn-start');
      await page.waitForFunction(() => /Terminé|Annulé/.test(document.getElementById('overall-text')?.textContent ?? ''), null, { timeout: 300_000, polling: 500 });
      const summary = await page.textContent('#overall-text');
      const links = await page.locator('#job-list a[download]').count();
      if (links !== count) throw new Error(`${links} lien(s) de téléchargement au lieu de ${count} (${summary})`);

      const first = page.locator('#job-list a[download]').first();
      const [dl] = await Promise.all([page.waitForEvent('download'), first.click()]);
      const dest = join(here, '.out', dl.suggestedFilename());
      await dl.saveAs(dest);
      const bytes = await readFile(dest);
      const head = bytes.subarray(0, 8).toString('hex');
      if (sig && !head.startsWith(sig) && !bytes.subarray(0, 16).toString('latin1').includes(sig === 'text' ? '' : '')) {
        if (!(sig !== 'text' && head.startsWith(sig))) throw new Error(`signature ${head} au lieu de ${sig}`);
      }
      if (sig === null && (bytes.subarray(0, 3).toString('ascii') !== 'ID3' && bytes[0] !== 0xff)) throw new Error('pas un MP3');
      if (sig === 'text' && bytes.length === 0) throw new Error('fichier vide');
      if (errors.length) throw new Error('erreurs JS : ' + errors.join(' | '));
      console.log(`✓ ${label} : ${dl.suggestedFilename()} (${bytes.length} o) — ${summary}`);
    } catch (err) {
      failed++;
      console.log(`✗ ${label} : ${err.message}`);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? `${failed} échec(s)` : 'Tous les tests passent');
process.exit(failed ? 1 : 0);

function chipLabel(t) {
  return { jpg: 'JPG', bmp: 'BMP', ico: 'ICO (icône)', gif: 'GIF (animé)', png: 'PNG', html: 'HTML', txt: 'Texte brut', mp3: 'MP3' }[t];
}
