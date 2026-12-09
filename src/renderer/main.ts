import type { ConvertisApi, FileInfo, JobEvent } from '../shared/api';
import {
  categoryOf, engineFor, FORMAT_LABELS, targetsFor,
} from '../shared/routes';

declare global {
  interface Window {
    convertis: ConvertisApi;
  }
}

const api = window.convertis;

// ---- Types d'état ----------------------------------------------------------------

type Status = 'idle' | 'queued' | 'running' | 'done' | 'error' | 'skipped' | 'cancelled';

interface Item extends FileInfo {
  status: Status;
  percent: number;
  message: string;
  outputs: string[];
}

const state = {
  step: 1 as 1 | 2 | 3,
  items: [] as Item[],
  target: null as string | null,
  outDir: '',
  jobId: null as string | null,
  queue: [] as Item[],
  running: false,
  finished: false,
  cancelled: false,
};

// Formats pour lesquels la qualité a un sens.
const QUALITY_TARGETS = new Set(['jpg', 'webp', 'mp3', 'ogg', 'm4a', 'opus', 'mp4', 'webm', 'mkv']);

// ---- Outils DOM -------------------------------------------------------------------

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...kids: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  for (const k of kids) {
    if (k === null || k === undefined || k === false) continue;
    node.append(typeof k === 'string' ? document.createTextNode(k) : k);
  }
  return node;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} Ko`;
  return `${(bytes / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`;
}

const baseName = (p: string) => p.split(/[\\/]/).pop() ?? p;

function showNotice(id: string, text: string | null): void {
  const node = $<HTMLElement>(id);
  node.textContent = text ?? '';
  node.hidden = !text;
}

// ---- Navigation entre étapes -------------------------------------------------------

function goto(step: 1 | 2 | 3): void {
  if (step >= 2 && state.items.length === 0) return;
  if (step === 3 && !state.target) return;
  state.step = step;
  for (const n of [1, 2, 3] as const) {
    $<HTMLElement>(`panel-${n}`).hidden = n !== step;
    const btn = document.querySelector<HTMLButtonElement>(`.step-btn[data-goto="${n}"]`)!;
    btn.setAttribute('aria-current', n === step ? 'step' : 'false');
    btn.disabled = (n >= 2 && state.items.length === 0) || (n === 3 && !state.target);
  }
  if (step === 2) renderTargets();
  if (step === 3) renderConvertStep();
}

// ---- Étape 1 : fichiers -------------------------------------------------------------

function addFiles(infos: FileInfo[]): void {
  const known = new Set(state.items.map((i) => i.path));
  let added = 0;
  for (const f of infos) {
    if (known.has(f.path)) continue;
    known.add(f.path);
    state.items.push({ ...f, status: 'idle', percent: 0, message: '', outputs: [] });
    added++;
  }
  // Une nouvelle liste invalide la cible choisie si elle n'existe plus.
  if (state.target && !state.items.some((i) => engineFor(i.ext, state.target!))) state.target = null;
  showNotice('notice', added === 0 && infos.length > 0 ? 'Ces fichiers sont déjà dans la liste.' : null);
  renderFiles();
}

function renderFiles(): void {
  const list = $<HTMLUListElement>('file-list');
  list.replaceChildren();
  for (const it of state.items) {
    const supported = targetsFor(it.ext).length > 0;
    const cat = categoryOf(it.ext);
    const catLabel = { image: 'Image', pdf: 'PDF', audio: 'Audio', video: 'Vidéo', document: 'Document' }[cat ?? 'document'] ?? '';
    const meta = supported
      ? `${catLabel} · ${formatSize(it.size)}`
      : `Format non reconnu · ${formatSize(it.size)}`;
    const remove = el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Retirer ${it.name}`, title: 'Retirer' }, '×');
    remove.addEventListener('click', () => {
      state.items = state.items.filter((x) => x.path !== it.path);
      renderFiles();
    });
    list.append(el('li', { class: supported ? 'file' : 'file unsupported' },
      el('span', { class: 'badge' }, it.ext.toUpperCase() || '?'),
      el('div', { class: 'file-main' },
        el('div', { class: 'file-name', title: it.path }, it.name),
        el('div', { class: 'file-meta' }, meta)),
      remove));
  }
  const n = state.items.length;
  $<HTMLElement>('count').textContent = n === 0 ? 'Aucun fichier' : `${n} fichier${n > 1 ? 's' : ''}`;
  $<HTMLButtonElement>('btn-next-1').disabled = n === 0;
  $<HTMLButtonElement>('btn-clear').disabled = n === 0;
  const btn2 = document.querySelector<HTMLButtonElement>('.step-btn[data-goto="2"]')!;
  btn2.disabled = n === 0;
  const btn3 = document.querySelector<HTMLButtonElement>('.step-btn[data-goto="3"]')!;
  btn3.disabled = !state.target;
}

async function pickFiles(): Promise<void> {
  addFiles(await api.pickFiles());
}

function setupDropZone(): void {
  const zone = $<HTMLElement>('drop');
  const prevent = (e: Event) => { e.preventDefault(); };
  // Empêche le navigateur d'ouvrir un fichier déposé hors de la zone.
  window.addEventListener('dragover', prevent);
  window.addEventListener('drop', prevent);

  zone.addEventListener('dragenter', (e) => { prevent(e); zone.classList.add('over'); });
  zone.addEventListener('dragover', (e) => { prevent(e); zone.classList.add('over'); });
  zone.addEventListener('dragleave', (e) => {
    if (!zone.contains(e.relatedTarget as Node | null)) zone.classList.remove('over');
  });
  zone.addEventListener('drop', async (e) => {
    prevent(e);
    zone.classList.remove('over');
    const files = Array.from(e.dataTransfer?.files ?? []);
    const paths = files.map((f) => api.getPathForFile(f));
    const infos = await api.inspect(paths);
    if (infos.length === 0) {
      showNotice('notice', 'Aucun fichier valide : les dossiers ne sont pas acceptés, déposez des fichiers.');
      return;
    }
    addFiles(infos);
  });
  zone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); void pickFiles(); }
  });
}

// ---- Étape 2 : format et options ------------------------------------------------------

function renderTargets(): void {
  const union = new Set<string>();
  for (const it of state.items) for (const t of targetsFor(it.ext)) union.add(t);
  // Ordre d'affichage = ordre de FORMAT_LABELS (images, PDF, audio, vidéo, documents).
  const targets = Object.keys(FORMAT_LABELS).filter((t) => union.has(t));

  const box = $<HTMLElement>('targets');
  box.replaceChildren();
  if (targets.length === 0) {
    showNotice('compat', 'Aucun format de sortie disponible pour ces fichiers.');
  }
  for (const t of targets) {
    const chip = el('button', {
      type: 'button', class: 'chip', role: 'radio',
      'aria-checked': String(state.target === t), 'data-target': t,
    }, FORMAT_LABELS[t]);
    chip.addEventListener('click', () => {
      state.target = t;
      renderTargets();
    });
    box.append(chip);
  }

  const t = state.target;
  const hasPdf = state.items.some((i) => i.ext === 'pdf');
  for (const opt of document.querySelectorAll<HTMLElement>('.opt')) {
    const kind = opt.dataset['for'];
    let show = false;
    if (kind === 'quality') show = !!t && QUALITY_TARGETS.has(t);
    if (kind === 'gif') show = t === 'gif';
    if (kind === 'pdf') show = !!t && (t === 'png' || t === 'jpg') && hasPdf;
    opt.hidden = !show;
  }
  $<HTMLElement>('options').hidden = !document.querySelector('.opt:not([hidden])');

  if (t) {
    const ok = state.items.filter((i) => engineFor(i.ext, t)).length;
    const missing = state.items.length - ok;
    const soffice = t === 'pdf' && state.items.some((i) => ['doc', 'docx', 'odt', 'rtf', 'xls', 'xlsx', 'ods', 'ppt', 'pptx', 'odp'].includes(i.ext));
    showNotice('compat', missing > 0
      ? `${missing} fichier${missing > 1 ? 's' : ''} ne ${missing > 1 ? 'seront' : 'sera'} pas converti${missing > 1 ? 's' : ''} vers ${FORMAT_LABELS[t]} (format incompatible) et ${missing > 1 ? 'seront' : 'sera'} ignoré${missing > 1 ? 's' : ''}.`
      : soffice ? 'Les documents Office passent par LibreOffice (pdf).' : null);
  } else {
    showNotice('compat', null);
  }
  $<HTMLButtonElement>('btn-next-2').disabled = !t;
  document.querySelector<HTMLButtonElement>('.step-btn[data-goto="3"]')!.disabled = !t;
}

function currentOptions() {
  return {
    quality: $<HTMLSelectElement>('opt-quality').value as 'high' | 'medium' | 'low',
    gifWidth: Number($<HTMLSelectElement>('opt-gif-width').value),
    gifFps: Number($<HTMLSelectElement>('opt-gif-fps').value),
    pdfDpi: Number($<HTMLSelectElement>('opt-dpi').value),
  };
}

// ---- Étape 3 : conversion ----------------------------------------------------------------

function renderConvertStep(): void {
  $<HTMLElement>('outdir-path').textContent = state.outDir;
  const running = state.running;
  const finished = state.finished;
  $<HTMLButtonElement>('btn-start').hidden = running || finished;
  $<HTMLButtonElement>('btn-cancel').hidden = !running;
  $<HTMLButtonElement>('btn-new').hidden = !finished;
  $<HTMLButtonElement>('btn-change-dir').disabled = running;
  renderJobs();
}

function renderJobs(): void {
  const list = $<HTMLUListElement>('job-list');
  list.replaceChildren();
  for (const it of state.items) {
    const label = {
      idle: 'Prêt', queued: 'En attente', running: 'Conversion…', done: 'Terminé',
      error: 'Erreur', skipped: 'Ignoré', cancelled: 'Annulé',
    }[it.status];
    let meta = label;
    if (it.status === 'running') meta = `Conversion… ${Math.round(it.percent)} %${it.message ? ' · ' + it.message : ''}`;
    if (it.status === 'done') meta = `Terminé → ${it.outputs.map(baseName).join(', ')}`;
    if (it.status === 'error') meta = `Erreur : ${it.message}`;
    if (it.status === 'skipped') meta = `Ignoré : ${it.message || 'format incompatible'}`;

    const metaClass = it.status === 'error' ? 'file-meta err' : it.status === 'done' ? 'file-meta ok' : 'file-meta';
    const showBar = it.status === 'running' || it.status === 'done' || it.status === 'error';
    const fillClass = it.status === 'done' ? 'bar-fill ok' : it.status === 'error' ? 'bar-fill err' : 'bar-fill';
    const width = it.status === 'done' ? 100 : it.status === 'error' ? 100 : it.percent;

    const row = el('li', { class: 'file' + (it.status === 'skipped' ? ' unsupported' : '') },
      el('span', { class: 'badge' }, it.ext.toUpperCase() || '?'),
      el('div', { class: 'file-main' },
        el('div', { class: 'file-name', title: it.path }, it.name),
        el('div', { class: metaClass }, meta)),
)
    if (showBar) {
      const fill = el('div', { class: fillClass });
      fill.style.width = `${Math.max(0, Math.min(100, width))}%`;
      row.append(el('div', { class: 'bar' }, fill));
    }
    list.append(row);
  }
  updateOverall();
}

function updateOverall(): void {
  const total = state.queue.length;
  const fill = $<HTMLElement>('overall-fill');
  const text = $<HTMLElement>('overall-text');
  if (total === 0) {
    fill.style.width = '0%';
    text.textContent = '';
    return;
  }
  const done = state.queue.filter((i) => ['done', 'error', 'cancelled'].includes(i.status)).length;
  const ok = state.queue.filter((i) => i.status === 'done').length;
  const failed = state.queue.filter((i) => i.status === 'error').length;
  const pct = state.queue.reduce((s, i) => s + (i.status === 'done' || i.status === 'error' ? 100 : i.percent), 0) / total;
  fill.style.width = `${Math.min(100, pct)}%`;
  fill.className = 'bar-fill' + (state.finished && failed > 0 ? ' err' : state.finished ? ' ok' : '');
  if (state.finished && state.cancelled) {
    text.textContent = `Annulé : ${ok} réussie${ok > 1 ? 's' : ''} sur ${total}. Les fichiers déjà convertis sont dans le dossier de sortie.`;
  } else if (state.finished) {
    text.textContent = `Terminé : ${ok} réussie${ok > 1 ? 's' : ''}${failed ? `, ${failed} en erreur` : ''} sur ${total}.`;
  } else if (state.running) {
    text.textContent = `${done} / ${total} traité${done > 1 ? 's' : ''} · ne fermez pas l’application pendant la conversion.`;
  } else {
    text.textContent = `${total} fichier${total > 1 ? 's' : ''} prêt${total > 1 ? 's' : ''}.`;
  }
}

async function startConversion(): Promise<void> {
  const t = state.target;
  if (!t || state.running) return;

  state.queue = [];
  for (const it of state.items) {
    it.outputs = [];
    it.message = '';
    it.percent = 0;
    if (engineFor(it.ext, t)) {
      it.status = 'queued';
      state.queue.push(it);
    } else {
      it.status = 'skipped';
      it.message = 'format incompatible';
    }
  }
  if (state.queue.length === 0) {
    showNotice('compat', 'Aucun fichier compatible avec ce format.');
    return;
  }

  try {
    state.jobId = await api.startJob({
      files: state.queue.map((i) => ({ path: i.path, target: t })),
      outDir: state.outDir,
      options: currentOptions(),
    });
    state.running = true;
    state.finished = false;
    state.cancelled = false;
  } catch (err) {
    showNotice('compat', (err as Error).message);
    return;
  }
  renderConvertStep();
}

function onJobEvent(ev: JobEvent): void {
  if (ev.jobId !== state.jobId) return;
  const item = 'index' in ev ? state.queue[ev.index] : undefined;

  switch (ev.type) {
    case 'file-start':
      if (item) { item.status = 'running'; item.percent = 0; }
      break;
    case 'file-progress':
      if (item) { item.percent = ev.percent; item.message = ev.message ?? ''; }
      break;
    case 'file-done':
      if (item) { item.status = 'done'; item.percent = 100; item.outputs = ev.outputs; }
      break;
    case 'file-error':
      if (item) { item.status = 'error'; item.message = ev.message; }
      break;
    case 'job-done':
      state.running = false;
      state.finished = true;
      // Les fichiers non traités après une annulation repassent en « annulé ».
      for (const it of state.queue) if (it.status === 'queued' || it.status === 'running') it.status = 'cancelled';
      state.cancelled = ev.cancelled;
      break;
  }
  renderConvertStep();
}

async function cancelConversion(): Promise<void> {
  if (state.jobId) await api.cancelJob(state.jobId);
}

function resetAll(): void {
  state.items = [];
  state.queue = [];
  state.target = null;
  state.jobId = null;
  state.running = false;
  state.finished = false;
  state.cancelled = false;
  renderFiles();
  goto(1);
}

// ---- Démarrage ----------------------------------------------------------------------------

async function init(): Promise<void> {
  const info = await api.getInfo();
  state.outDir = info.outDir;
  $<HTMLElement>('version').textContent = `v${info.version}`;

  const missing: string[] = [];
  if (!info.tools.ffmpeg) missing.push('ffmpeg (audio/vidéo)');
  if (!info.tools.pandoc) missing.push('pandoc (documents)');
  if (!info.tools.soffice) missing.push('LibreOffice (Office vers PDF)');
  if (missing.length) {
    showNotice('notice', `Moteurs absents : ${missing.join(', ')}. Les conversions correspondantes échoueront.`);
  }

  setupDropZone();
  $<HTMLButtonElement>('btn-browse').addEventListener('click', () => void pickFiles());
  $<HTMLButtonElement>('btn-clear').addEventListener('click', () => { state.items = []; state.target = null; renderFiles(); showNotice('notice', null); });
  $<HTMLButtonElement>('btn-next-1').addEventListener('click', () => goto(2));
  $<HTMLButtonElement>('btn-next-2').addEventListener('click', () => goto(3));
  $<HTMLButtonElement>('btn-start').addEventListener('click', () => void startConversion());
  $<HTMLButtonElement>('btn-cancel').addEventListener('click', () => void cancelConversion());
  $<HTMLButtonElement>('btn-new').addEventListener('click', resetAll);
  $<HTMLButtonElement>('btn-open-dir').addEventListener('click', async () => {
    const ok = await api.openOutputDir(state.outDir);
    $<HTMLElement>('overall-text').textContent = ok ? $<HTMLElement>('overall-text').textContent : 'Impossible d’ouvrir le dossier (il n’existe pas encore).';
  });
  $<HTMLButtonElement>('btn-change-dir').addEventListener('click', async () => {
    const dir = await api.pickOutputDir();
    if (dir) { state.outDir = dir; renderConvertStep(); }
  });
  document.querySelectorAll<HTMLButtonElement>('[data-goto]').forEach((b) =>
    b.addEventListener('click', () => goto(Number(b.dataset['goto']) as 1 | 2 | 3)));

  api.onJobEvent(onJobEvent);
  renderFiles();
  goto(1);
}

void init();
