import React, { useState } from 'react';

interface FirstLaunchWizardProps {
  recommendedPath: string;
  onConfirm: (path: string) => void;
}

function FirstLaunchWizard({ recommendedPath, onConfirm }: FirstLaunchWizardProps): React.ReactElement {
  const [customPath, setCustomPath] = useState(recommendedPath);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const handleBrowse = async (): Promise<void> => {
    if (!window.electronAPI) return;
    setError(null);

    try {
      const selectedDir = await window.electronAPI.selectDirectory();
      if (selectedDir) {
        setCustomPath(selectedDir);
      }
    } catch {
      setError('无法打开目录选择器');
    }
  };

  const handleConfirm = async (): Promise<void> => {
    if (!window.electronAPI) return;
    if (!customPath.trim()) {
      setError('请选择数据存储目录');
      return;
    }

    setError(null);
    setChecking(true);

    try {
      const hasPermission = await window.electronAPI.checkWritePermission(customPath.trim());
      if (!hasPermission) {
        setError(`目录没有写入权限: ${customPath}`);
        setChecking(false);
        return;
      }

      await window.electronAPI.setDataDir(customPath.trim());
      await window.electronAPI.ensureDirectories(customPath.trim());
      onConfirm(customPath.trim());
    } catch (err) {
      setError(`设置失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setChecking(false);
    }
  };

  const overlayStyle: React.CSSProperties = {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2000,
  };

  const dialogStyle: React.CSSProperties = {
    backgroundColor: '#fff',
    borderRadius: '12px',
    padding: '40px',
    width: '560px',
    maxWidth: '90%',
    boxShadow: '0 8px 32px rgba(0, 0, 0, 0.2)',
  };

  const titleStyle: React.CSSProperties = {
    fontSize: '24px',
    fontWeight: 700,
    marginBottom: '8px',
    color: '#1a1a1a',
    textAlign: 'center',
  };

  const subtitleStyle: React.CSSProperties = {
    fontSize: '14px',
    color: '#888',
    marginBottom: '28px',
    textAlign: 'center',
  };

  const sectionStyle: React.CSSProperties = {
    marginBottom: '16px',
  };

  const labelStyle: React.CSSProperties = {
    fontSize: '13px',
    color: '#666',
    marginBottom: '6px',
    fontWeight: 500,
  };

  const inputRowStyle: React.CSSProperties = {
    display: 'flex',
    gap: '8px',
  };

  const inputStyle: React.CSSProperties = {
    flex: 1,
    padding: '10px 12px',
    border: '1px solid #d0d0d0',
    borderRadius: '4px',
    fontSize: '14px',
    fontFamily: 'monospace',
    color: '#333',
    outline: 'none',
  };

  const browseButtonStyle: React.CSSProperties = {
    padding: '10px 16px',
    border: '1px solid #d0d0d0',
    borderRadius: '4px',
    backgroundColor: '#f5f5f5',
    color: '#333',
    cursor: 'pointer',
    fontSize: '14px',
    whiteSpace: 'nowrap',
  };

  const noteStyle: React.CSSProperties = {
    fontSize: '13px',
    color: '#4a90d9',
    backgroundColor: '#eef4fc',
    padding: '12px 16px',
    borderRadius: '6px',
    marginTop: '20px',
    lineHeight: '1.5',
  };

  const errorStyle: React.CSSProperties = {
    color: '#e74c3c',
    fontSize: '13px',
    marginTop: '12px',
    padding: '10px 12px',
    backgroundColor: '#fef0ef',
    borderRadius: '4px',
  };

  const confirmButtonStyle: React.CSSProperties = {
    width: '100%',
    padding: '12px 0',
    border: 'none',
    borderRadius: '6px',
    backgroundColor: checking ? '#a0c4e8' : '#4a90d9',
    color: '#fff',
    cursor: checking ? 'not-allowed' : 'pointer',
    fontSize: '16px',
    fontWeight: 600,
    marginTop: '24px',
  };

  return (
    <div style={overlayStyle}>
      <div style={dialogStyle}>
        <div style={titleStyle}>欢迎使用 TransWizard</div>
        <div style={subtitleStyle}>语音转文字桌面应用</div>

        <div style={sectionStyle}>
          <div style={labelStyle}>推荐数据存储目录</div>
          <div style={inputRowStyle}>
            <input
              type="text"
              style={inputStyle}
              value={customPath}
              onChange={(e) => {
                setCustomPath(e.target.value);
                setError(null);
              }}
              placeholder="选择或输入数据存储目录"
            />
            <button style={browseButtonStyle} onClick={handleBrowse} disabled={checking}>
              浏览...
            </button>
          </div>
        </div>

        <div style={noteStyle}>
          所有应用数据将存储在此目录中，不会写入系统盘
        </div>

        {error && <div style={errorStyle}>{error}</div>}

        <button style={confirmButtonStyle} onClick={handleConfirm} disabled={checking}>
          {checking ? '正在设置...' : '确认'}
        </button>
      </div>
    </div>
  );
}

export default FirstLaunchWizard;