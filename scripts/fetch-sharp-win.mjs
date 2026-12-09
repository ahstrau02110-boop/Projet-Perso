// Ajoute les binaires natifs Windows de sharp dans node_modules (pour empaqueter le .exe depuis Linux).
// npm refuse d'installer un paquet d'une autre plateforme, donc on extrait les tarballs à la main.
// Sans effet sur la version Linux de sharp, utilisée pour les tests et le développement.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, renameSync, rmSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// Le paquet win32 embarque ses DLL libvips : il suffit seul.
const PKGS = [
  { name: '@img/sharp-win32-x64', version: '0.35.6' },
];

for (const { name, version } of PKGS) {
  const target = join(root, 'node_modules', ...name.split('/'));
  if (existsSync(join(target, 'package.json'))) {
    console.log(`✓ ${name} déjà présent`);
    continue;
  }
  const work = mkdtempSync(join(tmpdir(), 'sharp-win-'));
  const tgz = execFileSync('npm', ['pack', `${name}@${version}`, '--pack-destination', work], { encoding: 'utf8' })
    .trim().split('\n').pop().trim();
  execFileSync('tar', ['-xzf', join(work, tgz), '-C', work]);
  mkdirSync(dirname(target), { recursive: true });
  renameSync(join(work, 'package'), target);
  rmSync(work, { recursive: true, force: true });
  console.log(`✓ ${name}@${version} → ${target}`);
}
