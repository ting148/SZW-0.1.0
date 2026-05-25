import React, { useState, useRef, useEffect } from 'react';

interface UrlImportDialogProps {
  visible: boolean;
  onClose: () => void;
  onImport: (url: string) => void;
}

function isValidUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function UrlImportDialog({ visible, onClose, onImport }: UrlImportDialogProps): React.ReactElement | null {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (visible) {
      setUrl('');
      setError('');
      setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
    }
  }, [visible]);

  if (!visible) return null;

  const handleConfirm = () => {
    const trimmed = url.trim();
    if (!trimmed) {
      setError('请输入视频链接');
      return;
    }
    if (!isValidUrl(trimmed)) {
      setError('请输入有效的 URL 地址');
      return;
    }
    setError('');
    onImport(trimmed);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleConfirm();
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div style={dialogStyle} onClick={(e) => e.stopPropagation()}>
        <h3 style={titleStyle}>导入视频链接</h3>
        <input
          ref={inputRef}
          type="text"
          style={{
            ...inputStyle,
            ...(error ? inputErrorStyle : {}),
          }}
          placeholder="粘贴视频链接（支持 B站、YouTube 等）"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setError('');
          }}
          onKeyDown={handleKeyDown}
        />
        {error && <div style={errorTextStyle}>{error}</div>}
        <div style={buttonRowStyle}>
          <button style={cancelButtonStyle} onClick={onClose}>
            取消
          </button>
          <button style={confirmButtonStyle} onClick={handleConfirm}>
            确认
          </button>
        </div>
      </div>
    </div>
  );
}

const overlayStyle: React.CSSProperties = {
  position: 'fixed',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  backgroundColor: 'rgba(0, 0, 0, 0.4)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 999,
};

const dialogStyle: React.CSSProperties = {
  backgroundColor: '#fff',
  borderRadius: '12px',
  padding: '28px',
  width: '420px',
  maxWidth: '90vw',
  boxShadow: '0 8px 30px rgba(0, 0, 0, 0.15)',
};

const titleStyle: React.CSSProperties = {
  margin: '0 0 18px 0',
  fontSize: '16px',
  fontWeight: 600,
  color: '#1e293b',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '10px 14px',
  fontSize: '14px',
  border: '1px solid #d1d5db',
  borderRadius: '8px',
  outline: 'none',
  boxSizing: 'border-box',
  transition: 'border-color 0.15s',
};

const inputErrorStyle: React.CSSProperties = {
  borderColor: '#ef4444',
};

const errorTextStyle: React.CSSProperties = {
  color: '#ef4444',
  fontSize: '12px',
  marginTop: '6px',
};

const buttonRowStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'flex-end',
  gap: '10px',
  marginTop: '20px',
};

const cancelButtonStyle: React.CSSProperties = {
  padding: '8px 18px',
  fontSize: '13px',
  backgroundColor: '#f1f5f9',
  color: '#475569',
  border: '1px solid #e2e8f0',
  borderRadius: '6px',
  cursor: 'pointer',
  fontWeight: 500,
};

const confirmButtonStyle: React.CSSProperties = {
  padding: '8px 18px',
  fontSize: '13px',
  backgroundColor: '#3b82f6',
  color: '#fff',
  border: 'none',
  borderRadius: '6px',
  cursor: 'pointer',
  fontWeight: 500,
};

export default UrlImportDialog;