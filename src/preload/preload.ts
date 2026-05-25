import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  ping: () => ipcRenderer.invoke('ping'),
  on: (channel: string, callback: (...args: unknown[]) => void) => {
    const validChannels = [
      'transcription-progress',
      'transcription-complete',
      'download-progress',
      'menu-open-file',
      'menu-import-url',
      'menu-export-txt',
      'menu-open-settings',
    ];
    if (validChannels.includes(channel)) {
      ipcRenderer.on(channel, (_event, ...args) => callback(...args));
    }
  },
  send: (channel: string, data: unknown) => {
    const validChannels = ['start-transcription', 'stop-transcription', 'check-subtitles', 'extract-subtitles', 'get-transcription-result'];
    if (validChannels.includes(channel)) {
      ipcRenderer.send(channel, data);
    }
  },
  getRecommendedPath: () => ipcRenderer.invoke('get-recommended-path'),
  checkWritePermission: (dir: string) => ipcRenderer.invoke('check-write-permission', dir),
  migrateData: (oldDir: string, newDir: string) => ipcRenderer.invoke('migrate-data', oldDir, newDir),
  getDataDir: () => ipcRenderer.invoke('get-data-dir'),
  setDataDir: (dir: string) => ipcRenderer.invoke('set-data-dir', dir),
  openInExplorer: (dir: string) => ipcRenderer.invoke('open-in-explorer', dir),
  selectDirectory: () => ipcRenderer.invoke('select-directory'),
  ensureDirectories: (dir: string) => ipcRenderer.invoke('ensure-directories', dir),
  openFileDialog: () => ipcRenderer.invoke('open-file-dialog'),
  openFolderDialog: () => ipcRenderer.invoke('open-folder-dialog'),
  importFiles: (paths: string[]) => ipcRenderer.invoke('import-files', paths),
  deleteFile: (fileId: string) => ipcRenderer.invoke('delete-file', fileId),
  downloadFromUrl: (url: string) => ipcRenderer.invoke('download-from-url', url),
  onDownloadProgress: (callback: (data: { progress: number; status: string }) => void) => {
    ipcRenderer.on('download-progress', (_event, data) => callback(data));
  },
  removeDownloadProgressListener: () => {
    ipcRenderer.removeAllListeners('download-progress');
  },
  checkSubtitles: (filePath: string) => ipcRenderer.invoke('check-subtitles', filePath),
  extractSubtitles: (filePath: string, fileId: string, dataDir: string) =>
    ipcRenderer.invoke('extract-subtitles', filePath, fileId, dataDir),
  startTranscription: (filePath: string, fileId: string, dataDir: string) =>
    ipcRenderer.invoke('start-transcription', filePath, fileId, dataDir),
  getTranscriptionResult: (fileId: string, dataDir: string) =>
    ipcRenderer.invoke('get-transcription-result', fileId, dataDir),
  onTranscriptionProgress: (callback: (data: { fileId: string; progress: number; stage: string }) => void) => {
    ipcRenderer.on('transcription-progress', (_event, data) => callback(data));
  },
  onTranscriptionComplete: (callback: (data: { fileId: string; result?: unknown; error?: string }) => void) => {
    ipcRenderer.on('transcription-complete', (_event, data) => callback(data));
  },
  removeTranscriptionListeners: () => {
    ipcRenderer.removeAllListeners('transcription-progress');
    ipcRenderer.removeAllListeners('transcription-complete');
  },
  onMenuOpenFile: (callback: () => void) => {
    ipcRenderer.on('menu-open-file', () => callback());
  },
  onMenuImportUrl: (callback: () => void) => {
    ipcRenderer.on('menu-import-url', () => callback());
  },
  onMenuExportTxt: (callback: () => void) => {
    ipcRenderer.on('menu-export-txt', () => callback());
  },
  onMenuOpenSettings: (callback: () => void) => {
    ipcRenderer.on('menu-open-settings', () => callback());
  },
  removeMenuListeners: () => {
    ipcRenderer.removeAllListeners('menu-open-file');
    ipcRenderer.removeAllListeners('menu-import-url');
    ipcRenderer.removeAllListeners('menu-export-txt');
    ipcRenderer.removeAllListeners('menu-open-settings');
  },
  exportTxt: (fileId: string, dataDir: string) => ipcRenderer.invoke('export-txt', fileId, dataDir),
});