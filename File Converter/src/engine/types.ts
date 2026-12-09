import type { Quality } from '../shared/routes';

/** Chemins des binaires externes (embarqués en production, système en développement/tests). */
export interface Tools {
  ffmpeg: string;
  pandoc: string;
  /** soffice (LibreOffice). Optionnel : sans lui, les Office → PDF sont désactivés. */
  soffice?: string;
}

/** Options simples choisies dans l'interface. */
export interface ConvertOptions {
  quality: Quality;
  /** Largeur du GIF en px ; 0 = taille d'origine. */
  gifWidth: number;
  gifFps: number;
  /** Résolution du rendu PDF → image, en points par pouce. */
  pdfDpi: number;
}

export interface ConvertContext {
  tools: Tools;
  /** Dossier de sortie (déjà créé). Les sorties y sont écrites sous un nom unique. */
  outDir: string;
  /** Dossier temporaire de travail (dans le dossier système temp). */
  workDir: string;
  signal: AbortSignal;
  /** Progression 0..100 pour le fichier courant, message optionnel. */
  progress: (percent: number, message?: string) => void;
}

export class ConvertError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConvertError';
  }
}

export class CancelledError extends Error {
  constructor() {
    super('Annulé');
    this.name = 'CancelledError';
  }
}
