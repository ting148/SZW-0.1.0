import { app, BrowserWindow, ipcMain, dialog, Menu } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { DataDirManager } from './dataDirManager';
import { openFileDialog, filterMediaFiles, createImportedFile, downloadFromUrl, ImportedFile } from './fileImport';
import { TranscriptionPipeline, TranscriptionResult } from './transcriptionPipeline';

let mainWindow: BrowserWindow | null = null;
let currentDataDir: string | null = null;
const fileList: ImportedFile[] = [];

function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function buildMenu(): void {
  const menuTemplate: Electron.MenuItemConstructorOptions[] = [
    {
      label: '文件',
      submenu: [
        {
          label: '打开文件...',
          accelerator: 'CmdOrCtrl+O',
          click: () => {
            mainWindow?.webContents.send('menu-open-file');
          },
        },
        {
          label: '导入链接...',
          accelerator: 'CmdOrCtrl+L',
          click: () => {
            mainWindow?.webContents.send('menu-import-url');
          },
        },
        { type: 'separator' },
        {
          label: '导出 TXT...',
          accelerator: 'CmdOrCtrl+S',
          click: () => {
            mainWindow?.webContents.send('menu-export-txt');
          },
        },
        { type: 'separator' },
        { label: '退出', accelerator: 'CmdOrCtrl+Q', role: 'quit' },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { label: '撤销', accelerator: 'CmdOrCtrl+Z', role: 'undo' },
        { label: '重做', accelerator: 'CmdOrCtrl+Shift+Z', role: 'redo' },
        { type: 'separator' },
        { label: '剪切', accelerator: 'CmdOrCtrl+X', role: 'cut' },
        { label: '复制', accelerator: 'CmdOrCtrl+C', role: 'copy' },
        { label: '粘贴', accelerator: 'CmdOrCtrl+V', role: 'paste' },
      ],
    },
    {
      label: '设置',
      submenu: [
        {
          label: '数据目录设置...',
          click: () => {
            mainWindow?.webContents.send('menu-open-settings');
          },
        },
      ],
    },
    {
      label: '帮助',
      submenu: [
        {
          label: '关于 TransWizard',
          click: () => {
            dialog.showMessageBox(mainWindow!, {
              type: 'info',
              title: '关于 TransWizard',
              message: 'TransWizard v1.0.0',
              detail: '本地音视频转写桌面应用\n基于 faster-whisper + FFmpeg',
            });
          },
        },
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(menuTemplate);
  Menu.setApplicationMenu(menu);
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();
  buildMenu();

  ipcMain.handle('ping', () => {
    return 'pong';
  });

  ipcMain.handle('get-recommended-path', async () => {
    return await DataDirManager.getRecommendedPath();
  });

  ipcMain.handle('check-write-permission', async (_event, dir: string) => {
    return await DataDirManager.checkWritePermission(dir);
  });

  ipcMain.handle('migrate-data', async (_event, oldDir: string, newDir: string) => {
    await DataDirManager.migrateData(oldDir, newDir);
  });

  ipcMain.handle('get-data-dir', () => {
    if (currentDataDir) {
      return currentDataDir;
    }
    const config = DataDirManager.loadConfig();
    if (config) {
      currentDataDir = config.dataDir;
      return currentDataDir;
    }
    return null;
  });

  ipcMain.handle('set-data-dir', async (_event, dir: string) => {
    DataDirManager.saveConfig({ dataDir: dir });
    await DataDirManager.ensureDirectories(dir);
    currentDataDir = dir;
  });

  ipcMain.handle('open-in-explorer', async (_event, dir: string) => {
    await DataDirManager.openInExplorer(dir);
  });

  ipcMain.handle('select-directory', async () => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory'],
      title: '选择数据存储目录',
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0];
  });

  ipcMain.handle('ensure-directories', async (_event, dir: string) => {
    await DataDirManager.ensureDirectories(dir);
  });

  ipcMain.handle('open-file-dialog', async () => {
    return await openFileDialog();
  });

  ipcMain.handle('open-folder-dialog', async () => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory'],
      title: '选择文件夹',
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0];
  });

  ipcMain.handle('import-files', async (_event, paths: string[]) => {
    const mediaPaths = await filterMediaFiles(paths);
    const newFiles: ImportedFile[] = [];
    for (const filePath of mediaPaths) {
      const existing = fileList.find((f) => f.path === filePath);
      if (existing) {
        newFiles.push(existing);
        continue;
      }
      const file = await createImportedFile(filePath);
      fileList.push(file);
      newFiles.push(file);
    }
    return newFiles;
  });

  ipcMain.handle('delete-file', (_event, fileId: string) => {
    const index = fileList.findIndex((f) => f.id === fileId);
    if (index !== -1) {
      fileList.splice(index, 1);
    }
    return true;
  });

  ipcMain.handle('download-from-url', async (_event, url: string) => {
    if (!currentDataDir) {
      throw new Error('请先设置数据存储目录');
    }
    const outputPath = await downloadFromUrl(url, currentDataDir, (progress, status) => {
      if (mainWindow) {
        mainWindow.webContents.send('download-progress', { progress, status });
      }
    });
    const file = await createImportedFile(outputPath);
    fileList.push(file);
    return file;
  });

  ipcMain.handle('check-subtitles', async (_event, filePath: string) => {
    return await TranscriptionPipeline.checkSubtitles(filePath);
  });

  ipcMain.handle('extract-subtitles', async (_event, filePath: string, fileId: string, dataDir: string) => {
    const subtitlesDir = path.join(dataDir, 'subtitles');
    if (!fs.existsSync(subtitlesDir)) {
      fs.mkdirSync(subtitlesDir, { recursive: true });
    }
    const outputPath = path.join(subtitlesDir, `${fileId}.txt`);
    return await TranscriptionPipeline.extractSubtitles(filePath, outputPath);
  });

  ipcMain.handle('start-transcription', async (_event, filePath: string, fileId: string, dataDir: string) => {
    const file = fileList.find((f) => f.id === fileId);
    if (file) {
      file.status = 'processing';
      if (mainWindow) {
        mainWindow.webContents.send('transcription-progress', { fileId, progress: 0, stage: 'detecting' });
      }
    }

    try {
      const result = await TranscriptionPipeline.processFile(
        filePath,
        fileId,
        dataDir,
        (progress, stage) => {
          if (mainWindow) {
            mainWindow.webContents.send('transcription-progress', { fileId, progress, stage });
          }
        }
      );

      if (file) {
        file.status = 'done';
        file.hasSubtitles = result.language === '';
        file.transcriptPath = path.join(dataDir, 'transcripts', `${fileId}.json`);
      }

      if (mainWindow) {
        mainWindow.webContents.send('transcription-complete', { fileId, result });
      }

      return result;
    } catch (err) {
      if (file) {
        file.status = 'error';
      }

      if (mainWindow) {
        mainWindow.webContents.send('transcription-complete', {
          fileId,
          error: (err as Error).message,
        });
      }

      throw err;
    }
  });

  ipcMain.handle('get-transcription-result', async (_event, fileId: string, dataDir: string) => {
    const transcriptPath = path.join(dataDir, 'transcripts', `${fileId}.json`);
    if (!fs.existsSync(transcriptPath)) {
      return null;
    }
    const content = fs.readFileSync(transcriptPath, 'utf-8');
    return JSON.parse(content) as TranscriptionResult;
  });

  ipcMain.handle('export-txt', async (_event, fileId: string, dataDir: string) => {
    const transcriptPath = path.join(dataDir, 'transcripts', `${fileId}.json`);
    if (!fs.existsSync(transcriptPath)) {
      throw new Error('转写结果不存在');
    }

    const content = fs.readFileSync(transcriptPath, 'utf-8');
    const result: TranscriptionResult = JSON.parse(content);

    let txt = '';
    for (const seg of result.segments) {
      const startTime = formatTime(seg.startTime);
      const endTime = formatTime(seg.endTime);
      const speaker = seg.speaker || '未知';
      txt += `[${startTime} - ${endTime}] ${speaker}：\n${seg.text}\n\n`;
    }

    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow!, {
      title: '导出文稿',
      defaultPath: `transcript_${fileId}.txt`,
      filters: [{ name: '文本文件', extensions: ['txt'] }],
    });

    if (canceled || !filePath) {
      return null;
    }

    fs.writeFileSync(filePath, txt, 'utf-8');
    return filePath;
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});