// Copie le moteur ffmpeg.wasm dans public/ffmpeg (servi par le site lui-même, aucun CDN).
// Le worker importe ses propres modules : on copie tout le dossier esm.
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'ffmpeg');
mkdirSync(out, { recursive: true });
const core = join(root, 'node_modules', '@ffmpeg', 'core', 'dist', 'esm');
const wrk = join(root, 'node_modules', '@ffmpeg', 'ffmpeg', 'dist', 'esm');
for (const f of ['ffmpeg-core.js', 'ffmpeg-core.wasm']) copyFileSync(join(core, f), join(out, f));
for (const f of readdirSync(wrk)) if (f.endsWith('.js')) copyFileSync(join(wrk, f), join(out, f));
console.log('ffmpeg.wasm copié dans public/ffmpeg');
