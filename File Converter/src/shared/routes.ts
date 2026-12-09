// Table de routage : pour une extension source et une cible, quel moteur convertit.
// Module pur (aucun import Node/Electron) : utilisé par le processus principal ET par l'interface.

export type Engine = 'image' | 'media' | 'pdf-raster' | 'pdf-make' | 'pandoc' | 'office';
export type Category = 'image' | 'pdf' | 'audio' | 'video' | 'document';
export type Quality = 'high' | 'medium' | 'low';

/** Normalise les alias d'extensions (jpeg → jpg, tif → tiff, htm → html…). */
export function normalizeExt(ext: string): string {
  const e = ext.replace(/^\./, '').toLowerCase();
  if (e === 'jpeg') return 'jpg';
  if (e === 'tif') return 'tiff';
  if (e === 'htm') return 'html';
  return e;
}

/** Extension normalisée d'un chemin ou d'un nom (Windows ou POSIX), sans dépendre de Node. */
export function extOf(pathOrName: string): string {
  const name = pathOrName.split(/[\\/]/).pop() ?? '';
  const dot = name.lastIndexOf('.');
  return dot <= 0 ? '' : normalizeExt(name.slice(dot + 1));
}

const IMAGE_IN = new Set(['png', 'jpg', 'webp', 'bmp', 'tiff', 'gif', 'ico']);
const IMAGE_OUT_SHARP = new Set(['png', 'jpg', 'webp', 'tiff', 'ico']);
const AUDIO_IN = new Set(['mp3', 'wav', 'ogg', 'flac', 'm4a', 'aac', 'opus', 'wma']);
const VIDEO_IN = new Set(['mp4', 'webm', 'mkv', 'mov', 'avi']);
const AUDIO_OUT = new Set(['mp3', 'wav', 'ogg', 'flac', 'm4a', 'opus']);
const VIDEO_OUT = new Set(['mp4', 'webm', 'mkv']);
const DOC_IN = new Set(['md', 'html', 'docx', 'odt', 'txt', 'epub', 'rtf']);
const DOC_OUT = new Set(['md', 'html', 'docx', 'odt', 'txt', 'epub', 'rtf']);
const OFFICE_IN = new Set(['doc', 'docx', 'odt', 'rtf', 'xls', 'xlsx', 'ods', 'ppt', 'pptx', 'odp']);

/** Moteur à utiliser pour convertir `input` vers `target`, ou null si la paire n'est pas gérée. */
export function engineFor(input: string, target: string): Engine | null {
  const i = normalizeExt(input);
  const t = normalizeExt(target);
  if (i === t) return null;

  if (i === 'pdf') return t === 'png' || t === 'jpg' ? 'pdf-raster' : null;

  if (t === 'pdf') {
    if (IMAGE_IN.has(i)) return 'pdf-make';
    if (OFFICE_IN.has(i)) return 'office';
    return null;
  }
  if (IMAGE_OUT_SHARP.has(t) && IMAGE_IN.has(i)) return 'image';
  if (t === 'bmp' || t === 'gif') return IMAGE_IN.has(i) || VIDEO_IN.has(i) ? 'media' : null;
  if (VIDEO_OUT.has(t)) return VIDEO_IN.has(i) || i === 'gif' ? 'media' : null;
  if (AUDIO_OUT.has(t)) return VIDEO_IN.has(i) || AUDIO_IN.has(i) ? 'media' : null;
  if (DOC_OUT.has(t) && DOC_IN.has(i)) return 'pandoc';
  return null;
}

/** Catégorie d'une extension source (pour l'icône et les libellés). */
export function categoryOf(ext: string): Category | null {
  const e = normalizeExt(ext);
  if (e === 'pdf') return 'pdf';
  if (IMAGE_IN.has(e)) return 'image';
  if (AUDIO_IN.has(e)) return 'audio';
  if (VIDEO_IN.has(e)) return 'video';
  if (DOC_IN.has(e) || OFFICE_IN.has(e)) return 'document';
  return null;
}

/** Toutes les cibles possibles pour une extension source. */
const ALL_TARGETS = [
  'png', 'jpg', 'webp', 'tiff', 'ico', 'bmp', 'gif', 'pdf',
  'mp3', 'wav', 'ogg', 'flac', 'm4a', 'opus',
  'mp4', 'webm', 'mkv',
  'md', 'html', 'docx', 'odt', 'txt', 'epub', 'rtf',
];

export function targetsFor(input: string): string[] {
  return ALL_TARGETS.filter((t) => engineFor(input, t) !== null);
}

/** Libellés français des formats (affichage). */
export const FORMAT_LABELS: Record<string, string> = {
  png: 'PNG', jpg: 'JPG', webp: 'WebP', tiff: 'TIFF', ico: 'ICO (icône)', bmp: 'BMP', gif: 'GIF (animé)',
  pdf: 'PDF', mp3: 'MP3', wav: 'WAV', ogg: 'OGG', flac: 'FLAC', m4a: 'M4A', opus: 'Opus',
  mp4: 'MP4', webm: 'WebM', mkv: 'MKV', md: 'Markdown', html: 'HTML', docx: 'Word (DOCX)',
  odt: 'OpenDocument (ODT)', txt: 'Texte brut', epub: 'EPUB', rtf: 'RTF',
};

export const QUALITY_LABELS: Record<Quality, string> = {
  high: 'Haute',
  medium: 'Moyenne',
  low: 'Légère',
};
