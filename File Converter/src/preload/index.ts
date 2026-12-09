import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { AppInfo, ConvertisApi, FileInfo, JobEvent, JobRequest } from '../shared/api';

// Surface minimale exposée à l'interface : aucun accès direct à Node ni à Electron.
const api: ConvertisApi = {
  // Dans Electron récent, File.path n'existe plus : webUtils donne le chemin réel.
  getPathForFile: (file: File) => webUtils.getPathForFile(file),
  getInfo: () => ipcRenderer.invoke('app:info') as Promise<AppInfo>,
  inspect: (paths: string[]) => ipcRenderer.invoke('files:inspect', paths) as Promise<FileInfo[]>,
  pickFiles: () => ipcRenderer.invoke('files:pick') as Promise<FileInfo[]>,
  pickOutputDir: () => ipcRenderer.invoke('dir:pick') as Promise<string | null>,
  openOutputDir: (dir: string) => ipcRenderer.invoke('dir:open', dir) as Promise<boolean>,
  startJob: (req: JobRequest) => ipcRenderer.invoke('job:start', req) as Promise<string>,
  cancelJob: (jobId: string) => ipcRenderer.invoke('job:cancel', jobId) as Promise<void>,
  onJobEvent: (cb: (ev: JobEvent) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, ev: JobEvent) => cb(ev);
    ipcRenderer.on('job:event', listener);
    return () => ipcRenderer.removeListener('job:event', listener);
  },
};

contextBridge.exposeInMainWorld('convertis', api);
