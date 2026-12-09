import { spawn, spawnSync } from 'node:child_process';
import { CancelledError } from './types';

export interface RunResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

export interface RunOptions {
  signal?: AbortSignal;
  /** Reçoit chaque morceau de stdout en direct (ex. progression ffmpeg). */
  onStdout?: (chunk: string) => void;
  /** Reçoit chaque morceau de stderr en direct. */
  onStderr?: (chunk: string) => void;
  timeoutMs?: number;
}

/** Tue un processus ET ses enfants (soffice.exe lance soffice.bin). Sans fenêtre console. */
export function killTree(pid: number | undefined): void {
  if (!pid) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true });
  } else {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      /* déjà terminé */
    }
  }
}

/**
 * Lance un binaire externe sans console (windowsHide) et renvoie son résultat.
 * L'annulation via AbortSignal tue tout l'arbre de processus.
 */
export function run(cmd: string, args: string[], opts: RunOptions = {}): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    if (opts.signal?.aborted) return reject(new CancelledError());

    const child = spawn(cmd, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let settled = false;
    let timer: NodeJS.Timeout | undefined;

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      opts.signal?.removeEventListener('abort', onAbort);
      fn();
    };

    const onAbort = () => {
      killTree(child.pid);
      finish(() => reject(new CancelledError()));
    };
    opts.signal?.addEventListener('abort', onAbort, { once: true });

    if (opts.timeoutMs) {
      timer = setTimeout(() => {
        killTree(child.pid);
        finish(() => reject(new Error(`Délai dépassé (${Math.round(opts.timeoutMs! / 1000)} s)`)));
      }, opts.timeoutMs);
    }

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      // On garde un tampon borné pour ne pas exploser la mémoire sur de longues vidéos.
      if (stdout.length < 2_000_000) stdout += chunk;
      opts.onStdout?.(chunk);
    });
    child.stderr.on('data', (chunk: string) => {
      if (stderr.length < 200_000) stderr += chunk;
      opts.onStderr?.(chunk);
    });

    child.on('error', (err) => finish(() => reject(err)));
    child.on('close', (code) => finish(() => resolve({ code, stdout, stderr })));
  });
}

/** Dernières lignes utiles d'un journal d'erreur, pour un message lisible. */
export function tailLines(text: string, n = 4): string {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return lines.slice(-n).join(' · ').slice(0, 400);
}
