import React, { useState, useEffect } from 'react';
import Settings from './components/Settings';
import FirstLaunchWizard from './components/FirstLaunchWizard';
import FileList from './components/FileList';
import Toolbar from './components/Toolbar';
import StatusBar from './components/StatusBar';
import UrlImportDialog from './components/UrlImportDialog';
import { TranscriptionView } from './components/TranscriptionView';
import type { ImportedFile } from './components/FileList';

interface TranscriptionSegment {
  speaker: string;
  text: string;
  startTime: number;
  endTime: number;
}

interface TranscriptionResult {
  segments: TranscriptionSegment[];
  language: string;
  duration: number;
}

interface TranscriptionProgress {
  fileId: string;
  progress: number;
  stage: string;
}

declare global {
  interface Window {
    electronAPI?: {
      ping: () => Promise<string>;
      on: (channel: string, callback: (...args: unknown[]) => void) => void;
      send: (channel: string, data: unknown) => void;
      getRecommendedPath: () => Promise<string>;
      checkWritePermission: (dir: string) => Promise<boolean>;
      migrateData: (oldDir: string, newDir: string) => Promise<void>;
      getDataDir: () => Promise<string | null>;
      setDataDir: (dir: string) => Promise<void>;
      openInExplorer: (dir: string) => Promise<void>;
      selectDirectory: () => Promise<string | null>;
      ensureDirectories: (dir: string) => Promise<void>;
      openFileDialog: () => Promise<string[]>;
      openFolderDialog: () => Promise<string | null>;
      importFiles: (paths: string[]) => Promise<ImportedFile[]>;
      deleteFile: (fileId: string) => Promise<boolean>;
      downloadFromUrl: (url: string) => Promise<ImportedFile>;
      onDownloadProgress: (callback: (data: { progress: number; status: string }) => void) => void;
      removeDownloadProgressListener: () => void;
      checkSubtitles: (filePath: string) => Promise<boolean>;
      extractSubtitles: (filePath: string, fileId: string, dataDir: string) => Promise<string>;
      startTranscription: (filePath: string, fileId: string, dataDir: string) => Promise<TranscriptionResult>;
      getTranscriptionResult: (fileId: string, dataDir: string) => Promise<TranscriptionResult | null>;
      onTranscriptionProgress: (callback: (data: TranscriptionProgress) => void) => void;
      onTranscriptionComplete: (callback: (data: { fileId: string; result?: TranscriptionResult; error?: string }) => void) => void;
      removeTranscriptionListeners: () => void;
      onMenuOpenFile: (callback: () => void) => void;
      onMenuOpenFolder: (callback: () => void) => void;
      onMenuImportUrl: (callback: () => void) => void;
      onMenuExportTxt: (callback: () => void) => void;
      onMenuOpenSettings: (callback: () => void) => void;
      onMenuSettings: (callback: () => void) => void;
      removeMenuListeners: () => void;
      exportTxt: (fileId: string, dataDir: string) => Promise<string | null>;
    };
  }
}

function formatTimestamp(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function App(): React.ReactElement {
  const [pingResult, setPingResult] = useState<string>('');
  const [dataDir, setDataDir] = useState<string | null>(null);
  const [recommendedPath, setRecommendedPath] = useState<string>('');
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [files, setFiles] = useState<ImportedFile[]>([]);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [urlDialogVisible, setUrlDialogVisible] = useState(false);
  const [statusText, setStatusText] = useState('就绪');
  const [processingProgress, setProcessingProgress] = useState<number | null>(null);
  const [processingStage, setProcessingStage] = useState<string>('');
  const [transcriptionResults, setTranscriptionResults] = useState<Record<string, TranscriptionResult>>({});
  const [transcribingFileId, setTranscribingFileId] = useState<string | null>(null);

  useEffect(() => {
    async function init(): Promise<void> {
      if (!window.electronAPI) {
        setLoading(false);
        return;
      }

      const dir = await window.electronAPI.getDataDir();
      const recommended = await window.electronAPI.getRecommendedPath();

      if (dir) {
        setDataDir(dir);
      }
      setRecommendedPath(recommended);
      setLoading(false);
    }

    init();
  }, []);

  useEffect(() => {
    const handleDragOver = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const handleDrop = async (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (!window.electronAPI || !dataDir) return;

      const droppedFiles = e.dataTransfer?.files;
      if (!droppedFiles || droppedFiles.length === 0) return;

      const paths: string[] = [];
      for (let i = 0; i < droppedFiles.length; i++) {
        const file = droppedFiles[i] as File & { path?: string };
        if (file.path) {
          paths.push(file.path);
        }
      }

      if (paths.length > 0) {
        const importedFiles = await window.electronAPI.importFiles(paths);
        setFiles((prev) => {
          const existingPaths = new Set(prev.map((f) => f.path));
          const newFiles = importedFiles.filter((f) => !existingPaths.has(f.path));
          return [...prev, ...newFiles];
        });
      }
    };

    document.addEventListener('dragover', handleDragOver);
    document.addEventListener('drop', handleDrop);

    return () => {
      document.removeEventListener('dragover', handleDragOver);
      document.removeEventListener('drop', handleDrop);
    };
  }, [dataDir]);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return;

    api.onMenuOpenFile(() => {
      handleOpenFiles();
    });

    api.onMenuImportUrl(() => {
      setUrlDialogVisible(true);
    });

    api.onMenuExportTxt(() => {
      handleExportTxt();
    });

    api.onMenuOpenSettings(() => {
      setSettingsVisible(true);
    });

    return () => {
      api.removeMenuListeners();
    };
  }, []);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return;

    api.onTranscriptionProgress((data) => {
      if (data.fileId === transcribingFileId) {
        setProcessingProgress(data.progress);
        setProcessingStage(data.stage);
        setFiles((prev) =>
          prev.map((f) =>
            f.id === data.fileId && f.status !== 'processing' ? { ...f, status: 'processing' as const } : f
          )
        );
      }
    });

    api.onTranscriptionComplete((data) => {
      if (data.fileId === transcribingFileId) {
        if (data.result) {
          setTranscriptionResults((prev) => ({ ...prev, [data.fileId]: data.result! }));
          setFiles((prev) =>
            prev.map((f) =>
              f.id === data.fileId
                ? { ...f, status: 'done' as const, hasSubtitles: data.result!.language === '', transcriptPath: null }
                : f
            )
          );
        } else if (data.error) {
          setFiles((prev) =>
            prev.map((f) =>
              f.id === data.fileId ? { ...f, status: 'error' as const } : f
            )
          );
        }
        setProcessingProgress(null);
        setProcessingStage('');
        setTranscribingFileId(null);
      }
    });

    return () => {
      api.removeTranscriptionListeners();
    };
  }, [transcribingFileId]);

  useEffect(() => {
    if (statusText === '就绪') return;
    const timer = setTimeout(() => setStatusText('就绪'), 3000);
    return () => clearTimeout(timer);
  }, [statusText]);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api || !dataDir) return;

    const pendingFiles = files.filter((f) => f.status === 'pending' && f.id !== transcribingFileId);
    if (pendingFiles.length === 0) return;

    const fileToTranscribe = pendingFiles[0];
    startTranscriptionForFile(fileToTranscribe);
  }, [files, dataDir, transcribingFileId]);

  const startTranscriptionForFile = async (file: ImportedFile) => {
    const api = window.electronAPI;
    if (!api || !dataDir) return;

    setTranscribingFileId(file.id);
    setProcessingProgress(0);
    setProcessingStage('detecting');
    setFiles((prev) =>
      prev.map((f) => (f.id === file.id ? { ...f, status: 'processing' as const } : f))
    );

    try {
      await api.startTranscription(file.path, file.id, dataDir);
    } catch (err) {
      setFiles((prev) =>
        prev.map((f) => (f.id === file.id ? { ...f, status: 'error' as const } : f))
      );
      setProcessingProgress(null);
      setProcessingStage('');
      setTranscribingFileId(null);
    }
  };

  const handlePing = async (): Promise<void> => {
    if (window.electronAPI) {
      const result = await window.electronAPI.ping();
      setPingResult(result);
    }
  };

  const handleWizardConfirm = (path: string): void => {
    setDataDir(path);
  };

  const handleDataDirChange = (newDir: string): void => {
    setDataDir(newDir);
  };

  const handleOpenFiles = async () => {
    if (!window.electronAPI) return;
    const paths = await window.electronAPI.openFileDialog();
    if (paths && paths.length > 0) {
      const importedFiles = await window.electronAPI.importFiles(paths);
      setFiles((prev) => {
        const existingPaths = new Set(prev.map((f) => f.path));
        const newFiles = importedFiles.filter((f) => !existingPaths.has(f.path));
        return [...prev, ...newFiles];
      });
    }
  };

  const handleImportUrl = () => {
    setUrlDialogVisible(true);
  };

  const handleExportTxt = async () => {
    const api = window.electronAPI;
    if (!api || !selectedFileId || !dataDir || !transcriptionResults[selectedFileId]) {
      setStatusText('没有可导出的内容');
      return;
    }
    try {
      setStatusText('正在导出...');
      const savedPath = await api.exportTxt(selectedFileId, dataDir);
      if (savedPath) {
        setStatusText(`导出成功: ${savedPath}`);
      } else {
        setStatusText('已取消导出');
      }
    } catch (err) {
      setStatusText(`导出失败: ${(err as Error).message}`);
    }
  };

  const handleUrlImport = async (url: string) => {
    if (!window.electronAPI) return;
    try {
      const file = await window.electronAPI.downloadFromUrl(url);
      setFiles((prev) => [...prev, file]);
    } catch (err) {
      console.error('下载失败:', err);
    }
  };

  const handleSelectFile = (fileId: string) => {
    setSelectedFileId(fileId);
  };

  const handleDeleteFile = async (fileId: string) => {
    if (!window.electronAPI) return;
    await window.electronAPI.deleteFile(fileId);
    setFiles((prev) => prev.filter((f) => f.id !== fileId));
    if (selectedFileId === fileId) {
      setSelectedFileId(null);
    }
  };

  const handleRetranscribe = (fileId: string) => {
    const file = files.find((f) => f.id === fileId);
    if (!file || !window.electronAPI || !dataDir) return;

    setFiles((prev) =>
      prev.map((f) => (f.id === fileId ? { ...f, status: 'pending' as const } : f))
    );
  };

  if (loading) {
    return (
      <div style={{ padding: '40px', fontFamily: 'system-ui, sans-serif', textAlign: 'center' }}>
        <p>加载中...</p>
      </div>
    );
  }

  if (!dataDir) {
    return (
      <div style={{ padding: '40px', fontFamily: 'system-ui, sans-serif' }}>
        <h1>TransWizard</h1>
        <p>Speech-to-text transcription desktop application</p>
        <FirstLaunchWizard
          recommendedPath={recommendedPath}
          onConfirm={handleWizardConfirm}
        />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', fontFamily: 'system-ui, sans-serif', overflow: 'hidden' }}>
      <Toolbar
        onOpenFiles={handleOpenFiles}
        onImportUrl={handleImportUrl}
        onExportTxt={handleExportTxt}
        onOpenSettings={() => setSettingsVisible(true)}
        hasTranscription={selectedFileId !== null && !!transcriptionResults[selectedFileId]}
      />
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        <FileList
          files={files}
          selectedFileId={selectedFileId}
          onSelectFile={handleSelectFile}
          onDeleteFile={handleDeleteFile}
          onRetranscribe={handleRetranscribe}
          onOpenFiles={handleOpenFiles}
          onImportUrl={handleImportUrl}
        />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px', borderBottom: '1px solid #e2e8f0' }}>
            <h1 style={{ fontSize: '18px', fontWeight: 600, color: '#1e293b', margin: 0 }}>TransWizard</h1>
            <button
              onClick={() => setSettingsVisible(true)}
              style={{
                padding: '6px 14px',
                border: '1px solid #d0d0d0',
                borderRadius: '4px',
                backgroundColor: '#fff',
                cursor: 'pointer',
                fontSize: '13px',
              }}
            >
              设置
            </button>
          </div>
          <div style={{ flex: 1, overflow: 'auto' }}>
            {processingProgress !== null && transcribingFileId ? (
              <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                <div style={{ fontSize: '16px', fontWeight: 500, color: '#374151', marginBottom: '12px' }}>
                  {processingStage === 'detecting' && '正在检测字幕...'}
                  {processingStage === 'extracting_subtitles' && '正在提取字幕...'}
                  {processingStage === 'extracting_audio' && '正在提取音频...'}
                  {processingStage === 'transcribing' && '正在转写...'}
                </div>
                <div style={{ width: '300px', height: '6px', backgroundColor: '#e5e7eb', borderRadius: '3px', overflow: 'hidden' }}>
                  <div style={{
                    width: `${processingProgress}%`,
                    height: '100%',
                    backgroundColor: '#3b82f6',
                    borderRadius: '3px',
                    transition: 'width 0.3s ease',
                  }} />
                </div>
                <div style={{ fontSize: '13px', color: '#6b7280', marginTop: '8px' }}>{processingProgress}%</div>
              </div>
            ) : selectedFileId && transcriptionResults[selectedFileId] ? (
              <TranscriptionView result={transcriptionResults[selectedFileId]} />
            ) : (
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '14px' }}>
                {selectedFileId ? '已选择文件' : '选择文件开始转写'}
              </div>
            )}
          </div>
        </div>
      </div>

      <StatusBar
        status={statusText}
        progress={processingProgress !== null ? processingProgress / 100 : null}
        isProcessing={processingProgress !== null}
      />

      <UrlImportDialog
        visible={urlDialogVisible}
        onClose={() => setUrlDialogVisible(false)}
        onImport={handleUrlImport}
      />

      <Settings
        dataDir={dataDir}
        onDataDirChange={handleDataDirChange}
        visible={settingsVisible}
        onClose={() => setSettingsVisible(false)}
      />
    </div>
  );
}

export default App;