import { app } from 'electron';
import { existsSync, promises as fs } from 'node:fs';
import { join } from 'node:path';
import type { Tools } from '../engine';

const EXE = process.platform === 'win32' ? '.exe' : '';

/** Dossier des binaires : resources/bin (dev) ou resources/bin dans l'installation (prod). */
export function binDir(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'bin')
    : join(app.getAppPath(), 'resources', 'bin');
}

function firstExisting(candidates: string[], fallback: string): string {
  return candidates.find((c) => existsSync(c)) ?? fallback;
}

export interface ResolvedTools {
  tools: Tools;
  available: { ffmpeg: boolean; pandoc: boolean; soffice: boolean };
}

/**
 * Trouve les binaires embarqués. En développement, un binaire absent du dossier
 * bin retombe sur la commande système (utile pour tester sous Linux).
 */
export function resolveTools(): ResolvedTools {
  const dir = binDir();
  const dev = !app.isPackaged;

  const ffmpeg = firstExisting([join(dir, `ffmpeg${EXE}`)], 'ffmpeg');
  const pandoc = firstExisting([join(dir, `pandoc${EXE}`)], 'pandoc');
  const sofficeCandidates = [
    join(dir, 'LibreOffice', 'App', 'libreoffice', 'program', `soffice${EXE}`),
    join(dir, 'LibreOffice', 'program', `soffice${EXE}`),
    join(dir, 'libreoffice', 'program', `soffice${EXE}`),
  ];
  const sofficeFound = sofficeCandidates.find((c) => existsSync(c));
  const soffice = sofficeFound ?? (dev ? 'soffice' : undefined);

  return {
    tools: { ffmpeg, pandoc, soffice },
    available: {
      ffmpeg: existsSync(ffmpeg) || dev,
      pandoc: existsSync(pandoc) || dev,
      soffice: Boolean(sofficeFound) || dev,
    },
  };
}

// ---- Réglages persistants (dossier de sortie choisi) -------------------------

interface Settings {
  outDir?: string;
}

const settingsFile = () => join(app.getPath('userData'), 'settings.json');

export function defaultOutDir(): string {
  return join(app.getPath('documents'), 'Convertis');
}

export async function loadSettings(): Promise<Settings> {
  try {
    const raw = JSON.parse(await fs.readFile(settingsFile(), 'utf8')) as Settings;
    return typeof raw.outDir === 'string' ? raw : {};
  } catch {
    return {};
  }
}

export async function saveSettings(s: Settings): Promise<void> {
  await fs.mkdir(app.getPath('userData'), { recursive: true });
  await fs.writeFile(settingsFile(), JSON.stringify(s, null, 2), 'utf8');
}
