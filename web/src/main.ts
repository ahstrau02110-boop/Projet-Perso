import { zipSync } from 'fflate';
import { convertFile, type Options, type Output } from './engine';
import { engineFor, extOf, FORMAT_LABELS, QUALITY_TARGETS, targetsFor } from './formats';

type Status = 'idle' | 'queued' | 'running' | 'done' | 'error' | 'skipped' | 'cancelled';

interface Item {
  file: File;
  status: Status;
  percent: number;
  message: string;
  outputs: Output[];
}

const state = {
  step: 1 as 1 | 2 | 3,
  items: [] as Item[],
  target: null as string | null,
  running: false,
  finished: false,
  cancel: false,
};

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
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`;
}

function showNotice(id: string, text: string | null): void {
  const node = $<HTMLElement>(id);
  node.textContent = text ?? '';
  node.hidden = !text;
}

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

// ---- Étape 1 -----------------------------------------------------------------------------

function addFiles(files: File[]): void {
  const known = new Set(state.items.map((i) => `${i.file.name}|${i.file.size}`));
  let added = 0;
  for (const f of files) {
    const key = `${f.name}|${f.size}`;
    if (known.has(key)) continue;
    known.add(key);
    state.items.push({ file: f, status: 'idle', percent: 0, message: '', outputs: [] });
    added++;
  }
  if (state.target && !state.items.some((i) => engineFor(i.file.name, state.target!))) state.target = null;
  const big = files.some((f) => f.size > 300 * 1024 * 1024);
  showNotice('notice', big
    ? 'Un fichier dépasse 300 Mo : la conversion peut échouer faute de mémoire dans le navigateur.'
    : added === 0 && files.length > 0 ? 'Ces fichiers sont déjà dans la liste.' : null);
  renderFiles();
}

function renderFiles(): void {
  const list = $<HTMLUListElement>('file-list');
  list.replaceChildren();
  for (const it of state.items) {
    const ext = extOf(it.file.name);
    const supported = targetsFor(it.file.name).length > 0;
    const remove = el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Retirer ${it.file.name}`, title: 'Retirer' }, '×');
    remove.addEventListener('click', () => {
      state.items = state.items.filter((x) => x.file !== it.file);
      renderFiles();
    });
    list.append(el('li', { class: supported ? 'file' : 'file unsupported' },
      el('span', { class: 'badge' }, ext.toUpperCase() || '?'),
      el('div', { class: 'file-main' },
        el('div', { class: 'file-name', title: it.file.name }, it.file.name),
        el('div', { class: 'file-meta' }, supported ? formatSize(it.file.size) : `Format non reconnu · ${formatSize(it.file.size)}`)),
      remove));
  }
  const n = state.items.length;
  $<HTMLElement>('count').textContent = n === 0 ? 'Aucun fichier' : `${n} fichier${n > 1 ? 's' : ''}`;
  $<HTMLButtonElement>('btn-next-1').disabled = n === 0;
  $<HTMLButtonElement>('btn-clear').disabled = n === 0;
  document.querySelector<HTMLButtonElement>('.step-btn[data-goto="2"]')!.disabled = n === 0;
  document.querySelector<HTMLButtonElement>('.step-btn[data-goto="3"]')!.disabled = !state.target;
}

function setupDrop(): void {
  const zone = $<HTMLElement>('drop');
  const input = $<HTMLInputElement>('file-input');
  const prevent = (e: Event) => e.preventDefault();
  // Un fichier déposé hors de la zone ne doit pas ouvrir la page dans le navigateur.
  window.addEventListener('dragover', prevent);
  window.addEventListener('drop', prevent);
  zone.addEventListener('dragenter', (e) => { prevent(e); zone.classList.add('over'); });
  zone.addEventListener('dragover', (e) => { prevent(e); zone.classList.add('over'); });
  zone.addEventListener('dragleave', (e) => {
    if (!zone.contains(e.relatedTarget as Node | null)) zone.classList.remove('over');
  });
  zone.addEventListener('drop', (e) => {
    prevent(e);
    zone.classList.remove('over');
    addFiles(Array.from(e.dataTransfer?.files ?? []));
  });
  $<HTMLButtonElement>('btn-browse').addEventListener('click', () => input.click());
  zone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); }
  });
  input.addEventListener('change', () => {
    addFiles(Array.from(input.files ?? []));
    input.value = '';
  });
}

// ---- Étape 2 -----------------------------------------------------------------------------

function renderTargets(): void {
  const union = new Set<string>();
  for (const it of state.items) for (const t of targetsFor(it.file.name)) union.add(t);
  const targets = Object.keys(FORMAT_LABELS).filter((t) => union.has(t));
  const box = $<HTMLElement>('targets');
  box.replaceChildren();
  if (targets.length === 0) showNotice('compat', 'Aucun format de sortie disponible pour ces fichiers.');
  for (const t of targets) {
    const chip = el('button', { type: 'button', class: 'chip', role: 'radio', 'aria-checked': String(state.target === t) }, FORMAT_LABELS[t]);
    chip.addEventListener('click', () => { state.target = t; renderTargets(); });
    box.append(chip);
  }
  const t = state.target;
  const hasPdf = state.items.some((i) => extOf(i.file.name) === 'pdf');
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
    const missing = state.items.filter((i) => !engineFor(i.file.name, t)).length;
    showNotice('compat', missing > 0
      ? `${missing} fichier${missing > 1 ? 's' : ''} ne sera pas converti vers ${FORMAT_LABELS[t]} (format incompatible) et sera ignoré.`
      : null);
  } else {
    showNotice('compat', null);
  }
  $<HTMLButtonElement>('btn-next-2').disabled = !t;
  document.querySelector<HTMLButtonElement>('.step-btn[data-goto="3"]')!.disabled = !t;
}

function currentOptions(): Options {
  return {
    quality: $<HTMLSelectElement>('opt-quality').value as Options['quality'],
    gifWidth: Number($<HTMLSelectElement>('opt-gif-width').value),
    gifFps: Number($<HTMLSelectElement>('opt-gif-fps').value),
    pdfDpi: Number($<HTMLSelectElement>('opt-dpi').value),
  };
}

// ---- Étape 3 -----------------------------------------------------------------------------

function renderConvertStep(): void {
  $<HTMLButtonElement>('btn-start').hidden = state.running || state.finished;
  $<HTMLButtonElement>('btn-cancel').hidden = !state.running;
  $<HTMLButtonElement>('btn-new').hidden = !state.finished;
  $<HTMLButtonElement>('btn-zip').hidden = !state.finished || allOutputs().length < 2;
  renderJobs();
}

function allOutputs(): Output[] {
  return state.items.flatMap((i) => i.outputs);
}

/** Nom unique dans le lot : deux sorties identiques reçoivent _1, _2… (jamais d'écrasement). */
function uniqueNames(outs: Output[]): Output[] {
  const seen = new Map<string, number>();
  return outs.map((o) => {
    const dot = o.name.lastIndexOf('.');
    const stem = dot > 0 ? o.name.slice(0, dot) : o.name;
    const ext = dot > 0 ? o.name.slice(dot) : '';
    const n = seen.get(o.name) ?? 0;
    seen.set(o.name, n + 1);
    return n === 0 ? o : { ...o, name: `${stem}_${n}${ext}` };
  });
}

function renderJobs(): void {
  const list = $<HTMLUListElement>('job-list');
  list.replaceChildren();
  const labels: Record<Status, string> = {
    idle: 'Prêt', queued: 'En attente', running: 'Conversion…', done: 'Terminé',
    error: 'Erreur', skipped: 'Ignoré', cancelled: 'Annulé',
  };
  for (const it of state.items) {
    const ext = extOf(it.file.name);
    let meta = labels[it.status];
    if (it.status === 'running') meta = `Conversion… ${Math.round(it.percent)} %${it.message ? ' · ' + it.message : ''}`;
    if (it.status === 'error') meta = `Erreur : ${it.message}`;
    if (it.status === 'skipped') meta = 'Ignoré : format incompatible';
    if (it.status === 'done') meta = `Terminé : ${it.outputs.length} fichier${it.outputs.length > 1 ? 's' : ''}`;
    const metaClass = it.status === 'error' ? 'file-meta err' : it.status === 'done' ? 'file-meta ok' : 'file-meta';

    const links = it.status === 'done'
      ? it.outputs.map((o) => {
          const url = URL.createObjectURL(o.blob);
          return el('a', { class: 'btn small', href: url, download: o.name }, `⬇ ${o.name}`);
        })
      : [];

    const row = el('li', { class: 'file' + (it.status === 'skipped' ? ' unsupported' : '') },
      el('span', { class: 'badge' }, ext.toUpperCase() || '?'),
      el('div', { class: 'file-main' },
        el('div', { class: 'file-name', title: it.file.name }, it.file.name),
        el('div', { class: metaClass }, meta),
        links.length ? el('div', { class: 'downloads' }, ...links) : null),
      el('span'));
    if (it.status === 'running' || it.status === 'done' || it.status === 'error') {
      const fill = el('div', { class: it.status === 'done' ? 'bar-fill ok' : it.status === 'error' ? 'bar-fill err' : 'bar-fill' });
      fill.style.width = `${it.status === 'running' ? it.percent : 100}%`;
      row.append(el('div', { class: 'bar' }, fill));
    }
    list.append(row);
  }
  updateOverall();
}

function updateOverall(): void {
  const queue = state.items.filter((i) => i.status !== 'skipped' && i.status !== 'idle');
  const fill = $<HTMLElement>('overall-fill');
  const text = $<HTMLElement>('overall-text');
  if (queue.length === 0) {
    fill.style.width = '0%';
    text.textContent = state.target ? `${state.items.length} fichier${state.items.length > 1 ? 's' : ''} prêt${state.items.length > 1 ? 's' : ''}.` : '';
    return;
  }
  const done = queue.filter((i) => ['done', 'error', 'cancelled'].includes(i.status)).length;
  const ok = queue.filter((i) => i.status === 'done').length;
  const failed = queue.filter((i) => i.status === 'error').length;
  const pct = queue.reduce((s, i) => s + (i.status === 'done' || i.status === 'error' ? 100 : i.percent), 0) / queue.length;
  fill.style.width = `${Math.min(100, pct)}%`;
  fill.className = 'bar-fill' + (state.finished && failed > 0 ? ' err' : state.finished ? ' ok' : '');
  if (state.finished && state.cancel) {
    text.textContent = `Annulé : ${ok} réussie${ok > 1 ? 's' : ''} sur ${queue.length}.`;
  } else if (state.finished) {
    text.textContent = `Terminé : ${ok} réussie${ok > 1 ? 's' : ''}${failed ? `, ${failed} en erreur` : ''} sur ${queue.length}.`;
  } else {
    text.textContent = `${done} / ${queue.length} traité${done > 1 ? 's' : ''} · gardez cet onglet ouvert pendant la conversion.`;
  }
}

async function startConversion(): Promise<void> {
  const target = state.target;
  if (!target || state.running) return;
  state.cancel = false;
  state.finished = false;
  for (const it of state.items) {
    it.outputs = [];
    it.message = '';
    it.percent = 0;
    if (engineFor(it.file.name, target)) it.status = 'queued';
    else { it.status = 'skipped'; it.message = 'format incompatible'; }
  }
  state.running = true;
  renderConvertStep();
  const opts = currentOptions();

  for (const it of state.items) {
    if (state.cancel) break;
    if (it.status !== 'queued') continue;
    it.status = 'running';
    renderJobs();
    try {
      const outs = await convertFile(it.file, target, opts, (percent, message) => {
        it.percent = percent;
        it.message = message ?? '';
        renderJobs();
      });
      it.outputs = uniqueNames(outs);
      it.status = 'done';
    } catch (err) {
      it.status = 'error';
      it.message = (err as Error).message || 'Erreur inconnue';
    }
    renderJobs();
  }

  for (const it of state.items) if (it.status === 'queued' || it.status === 'running') it.status = 'cancelled';
  state.running = false;
  state.finished = true;
  renderConvertStep();
}

function cancelConversion(): void {
  state.cancel = true;
  $<HTMLButtonElement>('btn-cancel').disabled = true;
}

function downloadZip(): void {
  // Archive construite à partir des blobs (lecture asynchrone).
  void (async () => {
    const entries: Record<string, Uint8Array> = {};
    const outs = uniqueNames(allOutputs());
    for (const o of outs) entries[o.name] = new Uint8Array(await o.blob.arrayBuffer());
    const zip = zipSync(entries, { level: 0 });
    const url = URL.createObjectURL(new Blob([zip.buffer as ArrayBuffer], { type: 'application/zip' }));
    const a = el('a', { href: url, download: 'convertis-resultats.zip' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  })();
}

function resetAll(): void {
  state.items = [];
  state.target = null;
  state.running = false;
  state.finished = false;
  state.cancel = false;
  renderFiles();
  goto(1);
}

// ---- Démarrage ---------------------------------------------------------------------------

setupDrop();
$<HTMLButtonElement>('btn-next-1').addEventListener('click', () => goto(2));
$<HTMLButtonElement>('btn-next-2').addEventListener('click', () => goto(3));
$<HTMLButtonElement>('btn-clear').addEventListener('click', () => { state.items = []; state.target = null; showNotice('notice', null); renderFiles(); });
$<HTMLButtonElement>('btn-start').addEventListener('click', () => void startConversion());
$<HTMLButtonElement>('btn-cancel').addEventListener('click', cancelConversion);
$<HTMLButtonElement>('btn-new').addEventListener('click', resetAll);
$<HTMLButtonElement>('btn-zip').addEventListener('click', downloadZip);
document.querySelectorAll<HTMLButtonElement>('[data-goto]').forEach((b) =>
  b.addEventListener('click', () => goto(Number(b.dataset['goto']) as 1 | 2 | 3)));
renderFiles();
goto(1);
