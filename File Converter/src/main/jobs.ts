import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, isAbsolute } from 'node:path';
import { randomUUID } from 'node:crypto';
import { convertFile, CancelledError, type ConvertOptions, type Tools } from '../engine';
import { engineFor, extOf, normalizeExt } from '../shared/routes';
import type { JobEvent, JobRequest } from '../shared/api';

const QUALITIES = ['high', 'medium', 'low'] as const;

/** Valide et borne les options reçues du renderer (on ne fait pas confiance à l'entrée). */
export function sanitizeOptions(raw: JobRequest['options']): ConvertOptions {
  const quality = (QUALITIES as readonly string[]).includes(raw.quality) ? raw.quality : 'medium';
  const clamp = (n: number, min: number, max: number, def: number) =>
    Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : def;
  return {
    quality,
    gifWidth: clamp(raw.gifWidth, 0, 4096, 480),
    gifFps: clamp(raw.gifFps, 1, 60, 15),
    pdfDpi: clamp(raw.pdfDpi, 72, 600, 150),
  };
}

/** Valide la requête complète ; lève une erreur si la forme est invalide. */
export function validateRequest(req: JobRequest): void {
  if (!req || typeof req !== 'object') throw new Error('Requête invalide');
  if (typeof req.outDir !== 'string' || !isAbsolute(req.outDir)) throw new Error('Dossier de sortie invalide');
  if (!Array.isArray(req.files) || req.files.length === 0) throw new Error('Aucun fichier à convertir');
  if (req.files.length > 5000) throw new Error('Trop de fichiers dans une seule conversion');
  for (const f of req.files) {
    if (typeof f?.path !== 'string' || !isAbsolute(f.path)) throw new Error('Chemin de fichier invalide');
    if (typeof f.target !== 'string') throw new Error('Format cible invalide');
  }
}

/**
 * Exécute les conversions une par une (une seule tâche à la fois : évite les
 * conflits entre instances LibreOffice et garde la machine réactive).
 */
export class JobRunner {
  private active: { id: string; ctrl: AbortController } | null = null;

  constructor(
    private readonly tools: Tools,
    private readonly emit: (ev: JobEvent) => void,
  ) {}

  isBusy(): boolean {
    return this.active !== null;
  }

  async start(req: JobRequest): Promise<string> {
    validateRequest(req);
    if (this.active) throw new Error('Une conversion est déjà en cours');

    // Verrou posé AVANT les await : deux démarrages rapprochés ne peuvent pas passer ensemble.
    const id = randomUUID();
    const ctrl = new AbortController();
    this.active = { id, ctrl };
    try {
      await fs.mkdir(req.outDir, { recursive: true });
      const stat = await fs.stat(req.outDir);
      if (!stat.isDirectory()) throw new Error('Le dossier de sortie n’est pas un dossier');
    } catch (err) {
      this.active = null;
      throw err;
    }
    // Lancement en arrière-plan : le renderer reçoit les événements de progression.
    void this.run(id, req, sanitizeOptions(req.options), ctrl.signal);
    return id;
  }

  cancel(id: string): void {
    if (this.active?.id === id) this.active.ctrl.abort();
  }

  cancelAll(): void {
    this.active?.ctrl.abort();
  }

  private async run(id: string, req: JobRequest, opts: ConvertOptions, signal: AbortSignal): Promise<void> {
    let ok = 0;
    let failed = 0;
    const workDir = await fs.mkdtemp(join(tmpdir(), 'convertis-'));
    try {
      for (let index = 0; index < req.files.length; index++) {
        if (signal.aborted) break;
        const { path, target } = req.files[index];
        this.emit({ jobId: id, type: 'file-start', index });

        // Contrôle côté processus principal, indépendant de l'interface.
        if (!engineFor(extOf(path), target)) {
          failed++;
          this.emit({ jobId: id, type: 'file-error', index,
            message: `Conversion non prise en charge : ${normalizeExt(extOf(path))} → ${normalizeExt(target)}` });
          continue;
        }

        let lastSent = 0;
        try {
          const outputs = await convertFile(path, target, opts, {
            tools: this.tools,
            outDir: req.outDir,
            workDir,
            signal,
            progress: (percent, message) => {
              // Limite le débit d'événements (ffmpeg en émet beaucoup).
              const now = Date.now();
              if (now - lastSent < 100 && percent < 100) return;
              lastSent = now;
              this.emit({ jobId: id, type: 'file-progress', index, percent, message });
            },
          });
          ok++;
          this.emit({ jobId: id, type: 'file-done', index, outputs });
        } catch (err) {
          if (err instanceof CancelledError || signal.aborted) break;
          failed++;
          this.emit({ jobId: id, type: 'file-error', index, message: (err as Error).message || 'Erreur inconnue' });
        }
      }
    } finally {
      await fs.rm(workDir, { recursive: true, force: true }).catch(() => undefined);
      this.active = null;
      this.emit({ jobId: id, type: 'job-done', cancelled: signal.aborted, ok, failed, outDir: req.outDir });
    }
  }
}
