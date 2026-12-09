// Table de routage de la version web (sans Office : LibreOffice ne tourne pas dans un navigateur).

export type Engine = 'image' | 'media' | 'pdf-raster' | 'pdf-make' | 'docs';
export type Quality = 'high' | 'medium' | 'low';

/** Normalise une extension (jpeg → jpg, tif → tiff, htm → html). */
export function normExt(e: string): string {
  const x = e.replace(/^\./, '').toLowerCase();
  return x === 'jpeg' ? 'jpg' : x === 'tif' ? 'tiff' : x === 'htm' ? 'html' : x;
}

/** Extension d'un nom de fichier. */
export function extOf(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  return dot <= 0 ? '' : normExt(base.slice(dot + 1));
}

const IMG_IN = new Set(['png', 'jpg', 'webp', 'bmp', 'gif', 'ico', 'tiff']);
const IMG_OUT_CANVAS = new Set(['png', 'jpg', 'webp', 'bmp', 'ico']);
const AUDIO_IN = new Set(['mp3', 'wav', 'ogg', 'flac', 'm4a', 'aac', 'opus']);
const VIDEO_IN = new Set(['mp4', 'webm', 'mkv', 'mov']);
const AUDIO_OUT = new Set(['mp3', 'wav', 'ogg', 'flac', 'm4a', 'opus']);
const VIDEO_OUT = new Set(['mp4', 'webm', 'mkv']);
const DOC_IN = new Set(['md', 'txt', 'html', 'docx']);
const DOC_OUT = new Set(['md', 'html', 'txt']);

export function engineFor(input: string, target: string): Engine | null {
  const i = extOf(input);
  const t = normExt(target);
  if (!i || !t || i === t) return null;
  if (i === 'pdf') return t === 'png' || t === 'jpg' ? 'pdf-raster' : null;
  if (t === 'pdf') return IMG_IN.has(i) ? 'pdf-make' : null;
  if (IMG_OUT_CANVAS.has(t) && IMG_IN.has(i)) return 'image';
  if (t === 'gif') return IMG_IN.has(i) || VIDEO_IN.has(i) ? 'media' : null;
  if (VIDEO_OUT.has(t)) return VIDEO_IN.has(i) || i === 'gif' ? 'media' : null;
  if (AUDIO_OUT.has(t)) return VIDEO_IN.has(i) || AUDIO_IN.has(i) ? 'media' : null;
  if (DOC_OUT.has(t) && DOC_IN.has(i)) return 'docs';
  return null;
}

export function targetsFor(input: string): string[] {
  const all = ['png', 'jpg', 'webp', 'ico', 'bmp', 'gif', 'pdf', 'mp3', 'wav', 'ogg', 'flac', 'm4a', 'opus', 'mp4', 'webm', 'mkv', 'md', 'html', 'txt'];
  return all.filter((t) => engineFor(input, t) !== null);
}

export const FORMAT_LABELS: Record<string, string> = {
  png: 'PNG', jpg: 'JPG', webp: 'WebP', ico: 'ICO (icône)', bmp: 'BMP', gif: 'GIF (animé)', pdf: 'PDF',
  mp3: 'MP3', wav: 'WAV', ogg: 'OGG', flac: 'FLAC', m4a: 'M4A', opus: 'Opus',
  mp4: 'MP4', webm: 'WebM', mkv: 'MKV', md: 'Markdown', html: 'HTML', txt: 'Texte brut',
};

export const QUALITY_TARGETS = new Set(['jpg', 'webp', 'mp3', 'ogg', 'm4a', 'opus', 'mp4', 'webm', 'mkv']);
