import type { Quality } from './routes';

/** Fichier ajouté par l'utilisateur (chemin réel fourni par Electron). */
export interface FileInfo {
  path: string;
  name: string;
  ext: string;
  size: number;
}

export interface ConvertOptionsDto {
  quality: Quality;
  gifWidth: number;
  gifFps: number;
  pdfDpi: number;
}

export interface JobRequest {
  files: { path: string; target: string }[];
  outDir: string;
  options: ConvertOptionsDto;
}

export interface AppInfo {
  version: string;
  defaultOutDir: string;
  outDir: string;
  /** Outils disponibles : affichés dans l'interface si un moteur manque. */
  tools: { ffmpeg: boolean; pandoc: boolean; soffice: boolean };
}

export type JobEvent =
  | { jobId: string; type: 'file-start'; index: number }
  | { jobId: string; type: 'file-progress'; index: number; percent: number; message?: string }
  | { jobId: string; type: 'file-done'; index: number; outputs: string[] }
  | { jobId: string; type: 'file-error'; index: number; message: string }
  | { jobId: string; type: 'job-done'; cancelled: boolean; ok: number; failed: number; outDir: string };

/** Surface exposée au renderer par le preload (window.convertis). */
export interface ConvertisApi {
  getPathForFile(file: File): string;
  getInfo(): Promise<AppInfo>;
  inspect(paths: string[]): Promise<FileInfo[]>;
  pickFiles(): Promise<FileInfo[]>;
  pickOutputDir(): Promise<string | null>;
  openOutputDir(dir: string): Promise<boolean>;
  startJob(req: JobRequest): Promise<string>;
  cancelJob(jobId: string): Promise<void>;
  onJobEvent(cb: (ev: JobEvent) => void): () => void;
}
