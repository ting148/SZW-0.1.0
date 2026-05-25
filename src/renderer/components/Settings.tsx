import React, { useState } from 'react';

interface SettingsProps {
  dataDir: string | null;
  onDataDirChange: (newDir: string) => void;
  visible: boolean;
  onClose: () => void;
}

function Settings({ dataDir, onDataDirChange, visible, onClose }: SettingsProps): React.ReactElement | null {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [migrationProgress, setMigrationProgress] = useState<string>('');

  if (!visible) return null;

  const handleChangeDir = async (): Promise<void> => {
    if (!window.electronAPI) return;

    setError(null);
    setMigrationProgress('');

    try {
      const selectedDir = await window.electronAPI.selectDirectory();
      if (!selectedDir) return;

      if (selectedDir === dataDir) {
        setError('新目录与当前目录相同');
        return;
      }

      setMigrationProgress('正在检查写入权限...');
      const hasPermission = await window.electronAPI.checkWritePermission(selectedDir);
      if (!hasPermission) {
        setError(`目录没有写入权限: ${selectedDir}`);
        return;
      }

      if (dataDir) {
        setMigrationProgress('正在迁移数据...');
        try {
          await window.electronAPI.migrateData(dataDir, selectedDir);
        } catch (migrateErr) {
          setError(`数据迁移失败: ${migrateErr instanceof Error ? migrateErr.message : String(migrateErr)}`);
          return;
        }
      }

      setMigrationProgress('正在保存设置...');
      await window.electronAPI.setDataDir(selectedDir);
      await window.electronAPI.ensureDirectories(selectedDir);

      setMigrationProgress('');
      onDataDirChange(selectedDir);
    } catch (err) {
      setError(`操作失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDir = async (): Promise<void> => {
    if (!window.electronAPI || !dataDir) return;
    await window.electronAPI.openInExplorer(dataDir);
  };

  const overlayStyle: React.CSSProperties = {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  };

  const dialogStyle: React.CSSProperties = {
    backgroundColor: '#fff',
    borderRadius: '8px',
    padding: '32px',
    width: '520px',
    maxWidth: '90%',
    boxShadow: '0 4px 24px rgba(0, 0, 0, 0.15)',
  };

  const titleStyle: React.CSSProperties = {
    fontSize: '20px',
    fontWeight: 600,
    marginBottom: '24px',
    color: '#1a1a1a',
  };

  const sectionStyle: React.CSSProperties = {
    marginBottom: '20px',
  };

  const labelStyle: React.CSSProperties = {
    fontSize: '13px',
    color: '#666',
    marginBottom: '6px',
  };

  const dirPathStyle: React.CSSProperties = {
    fontSize: '14px',
    color: '#333',
    backgroundColor: '#f5f5f5',
    padding: '10px 12px',
    borderRadius: '4px',
    wordBreak: 'break-all',
    fontFamily: 'monospace',
  };

  const buttonRowStyle: React.CSSProperties = {
    display: 'flex',
    gap: '10px',
    marginTop: '8px',
  };

  const primaryButtonStyle: React.CSSProperties = {
    padding: '8px 16px',
    border: 'none',
    borderRadius: '4px',
    backgroundColor: '#4a90d9',
    color: '#fff',
    cursor: 'pointer',
    fontSize: '14px',
  };

  const secondaryButtonStyle: React.CSSProperties = {
    padding: '8px 16px',
    border: '1px solid #d0d0d0',
    borderRadius: '4px',
    backgroundColor: '#fff',
    color: '#333',
    cursor: 'pointer',
    fontSize: '14px',
  };

  const errorStyle: React.CSSProperties = {
    color: '#e74c3c',
    fontSize: '13px',
    marginTop: '12px',
    padding: '10px 12px',
    backgroundColor: '#fef0ef',
    borderRadius: '4px',
  };

  const progressStyle: React.CSSProperties = {
    color: '#4a90d9',
    fontSize: '13px',
    marginTop: '12px',
    padding: '10px 12px',
    backgroundColor: '#eef4fc',
    borderRadius: '4px',
  };

  const footerStyle: React.CSSProperties = {
    display: 'flex',
    justifyContent: 'flex-end',
    marginTop: '24px',
  };

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div style={dialogStyle} onClick={(e) => e.stopPropagation()}>
        <div style={titleStyle}>设置</div>

        <div style={sectionStyle}>
          <div style={labelStyle}>数据存储目录</div>
          <div style={dirPathStyle}>{dataDir || '未设置'}</div>
          <div style={buttonRowStyle}>
            <button
              style={secondaryButtonStyle}
              onClick={handleOpenDir}
              disabled={!dataDir || loading}
            >
              打开文件夹
            </button>
            <button
              style={primaryButtonStyle}
              onClick={handleChangeDir}
              disabled={loading}
            >
              更改
            </button>
          </div>
        </div>

        {migrationProgress && (
          <div style={progressStyle}>{migrationProgress}</div>
        )}

        {error && <div style={errorStyle}>{error}</div>}

        <div style={footerStyle}>
          <button style={secondaryButtonStyle} onClick={onClose} disabled={loading}>
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}

export default Settings;