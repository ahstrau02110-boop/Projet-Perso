import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell } from 'electron';
import { promises as fs } from 'node:fs';
import { basename, isAbsolute, join } from 'node:path';
import { extOf } from '../shared/routes';
import type { AppInfo, FileInfo, JobEvent, JobRequest } from '../shared/api';
import { defaultOutDir, loadSettings, resolveTools, saveSettings } from './paths';
import { JobRunner } from './jobs';

/** URL du serveur Vite en développement ; absente en production. */
const DEV_URL = process.env['ELECTRON_RENDERER_URL'];
const isDev = !app.isPackaged;

let mainWindow: BrowserWindow | null = null;
let outDir = '';
const { tools, available } = resolveTools();

// Une seule instance : deux fenêtres sur le même dossier de sortie seraient confuses.
if (!app.requestSingleInstanceLock()) {
  app.quit();
}

const runner = new JobRunner(tools, (ev: JobEvent) => {
  mainWindow?.webContents.send('job:event', ev);
});

// ---- Sécurité -----------------------------------------------------------------

/** Aucun appel réseau : seules les ressources locales (et le serveur Vite en dev) sont autorisées. */
function installNetworkGuard(): void {
  const devOrigin = DEV_URL ? new URL(DEV_URL).origin : null;
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    const url = details.url;
    const allowed =
      url.startsWith('file:') ||
      url.startsWith('devtools:') ||
      (devOrigin !== null && (url.startsWith(devOrigin) || url.startsWith(devOrigin.replace(/^http/, 'ws'))));
    callback({ cancel: !allowed });
  });
  // Aucune permission (caméra, micro, notifications, géolocalisation…) n'est accordée.
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
}

function isAppUrl(url: string): boolean {
  if (url.startsWith('file:')) return true;
  return DEV_URL !== undefined && url.startsWith(new URL(DEV_URL).origin);
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1040,
    height: 720,
    minWidth: 860,
    minHeight: 600,
    show: false,
    title: 'Convertis',
    backgroundColor: '#f5f6f8',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false,
    },
  });

  mainWindow.once('ready-to-show', () => mainWindow?.show());
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Pas de nouvelle fenêtre, pas de navigation hors de l'application.
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isAppUrl(url)) event.preventDefault();
  });

  if (DEV_URL) {
    void mainWindow.loadURL(DEV_URL);
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

// ---- Canaux IPC -----------------------------------------------------------------

async function inspect(paths: unknown[]): Promise<FileInfo[]> {
  const out: FileInfo[] = [];
  for (const p of paths) {
    if (typeof p !== 'string' || !isAbsolute(p)) continue;
    const st = await fs.stat(p).catch(() => null);
    if (!st?.isFile()) continue; // dossiers et chemins invalides ignorés
    out.push({ path: p, name: basename(p), ext: extOf(p), size: st.size });
  }
  return out;
}

function registerIpc(): void {
  ipcMain.handle('app:info', async (): Promise<AppInfo> => ({
    version: app.getVersion(),
    defaultOutDir: defaultOutDir(),
    outDir,
    tools: { ffmpeg: available.ffmpeg, pandoc: available.pandoc, soffice: available.soffice },
  }));

  ipcMain.handle('files:inspect', (_e, paths: unknown) =>
    inspect(Array.isArray(paths) ? paths.slice(0, 5000) : []));

  ipcMain.handle('files:pick', async () => {
    const res = await dialog.showOpenDialog(mainWindow!, {
      title: 'Choisir des fichiers à convertir',
      properties: ['openFile', 'multiSelections'],
    });
    return res.canceled ? [] : inspect(res.filePaths);
  });

  ipcMain.handle('dir:pick', async () => {
    const res = await dialog.showOpenDialog(mainWindow!, {
      title: 'Choisir le dossier de sortie',
      properties: ['openDirectory', 'createDirectory'],
      defaultPath: outDir,
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    outDir = res.filePaths[0];
    await saveSettings({ outDir }).catch(() => undefined);
    return outDir;
  });

  ipcMain.handle('dir:open', async (_e, dir: unknown) => {
    if (typeof dir !== 'string' || !isAbsolute(dir)) return false;
    const st = await fs.stat(dir).catch(() => null);
    if (!st?.isDirectory()) return false;
    return (await shell.openPath(dir)) === '';
  });

  ipcMain.handle('job:start', (_e, req: JobRequest) => runner.start(req));
  ipcMain.handle('job:cancel', (_e, id: unknown) => {
    if (typeof id === 'string') runner.cancel(id);
  });
}

// ---- Cycle de vie ------------------------------------------------------------------

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  installNetworkGuard();

  const settings = await loadSettings();
  outDir = settings.outDir && isAbsolute(settings.outDir) ? settings.outDir : defaultOutDir();

  registerIpc();
  createWindow();

  if (isDev) console.info('[convertis] outils :', tools, available);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Un job en cours est annulé proprement si l'utilisateur ferme l'application.
app.on('before-quit', () => runner.cancelAll());
