import React, { useState, useRef, useEffect, useCallback } from 'react';

export interface ImportedFile {
  id: string;
  name: string;
  path: string;
  type: 'video' | 'audio';
  duration: number | null;
  status: 'pending' | 'processing' | 'done' | 'error';
  hasSubtitles: boolean | null;
  transcriptPath: string | null;
}

export interface FileListProps {
  files: ImportedFile[];
  selectedFileId: string | null;
  onSelectFile: (fileId: string) => void;
  onDeleteFile: (fileId: string) => void;
  onRetranscribe: (fileId: string) => void;
  onOpenFiles: () => void;
  onImportUrl: () => void;
}

interface ContextMenuState {
  visible: boolean;
  x: number;
  y: number;
  fileId: string;
}

function formatDuration(seconds: number | null): string {
  if (seconds === null) return '--:--';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function FileList({
  files,
  selectedFileId,
  onSelectFile,
  onDeleteFile,
  onRetranscribe,
  onOpenFiles,
  onImportUrl,
}: FileListProps): React.ReactElement {
  const [contextMenu, setContextMenu] = useState<ContextMenuState>({
    visible: false,
    x: 0,
    y: 0,
    fileId: '',
  });
  const [loadingFileIds, setLoadingFileIds] = useState<Set<string>>(new Set());
  const menuRef = useRef<HTMLDivElement>(null);

  const closeContextMenu = useCallback(() => {
    setContextMenu((prev) => ({ ...prev, visible: false }));
  }, []);

  useEffect(() => {
    const handleClick = () => {
      closeContextMenu();
    };
    document.addEventListener('click', handleClick);
    return () => {
      document.removeEventListener('click', handleClick);
    };
  }, [closeContextMenu]);

  const handleContextMenu = (e: React.MouseEvent, fileId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({
      visible: true,
      x: e.clientX,
      y: e.clientY,
      fileId,
    });
  };

  const handleDelete = () => {
    onDeleteFile(contextMenu.fileId);
    closeContextMenu();
  };

  const handleRetranscribe = () => {
    onRetranscribe(contextMenu.fileId);
    closeContextMenu();
  };

  const renderStatusIcon = (status: ImportedFile['status']) => {
    const baseStyle: React.CSSProperties = {
      width: 18,
      height: 18,
      borderRadius: '50%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: 11,
      fontWeight: 'bold',
      flexShrink: 0,
    };

    switch (status) {
      case 'pending':
        return (
          <div style={{ ...baseStyle, backgroundColor: '#e5e7eb', color: '#6b7280' }} title="等待中">
            ○
          </div>
        );
      case 'processing':
        return (
          <div style={{ ...baseStyle, backgroundColor: '#fef3c7', color: '#d97706' }} title="处理中">
            ⟳
          </div>
        );
      case 'done':
        return (
          <div style={{ ...baseStyle, backgroundColor: '#d1fae5', color: '#059669' }} title="完成">
            ✓
          </div>
        );
      case 'error':
        return (
          <div style={{ ...baseStyle, backgroundColor: '#fee2e2', color: '#dc2626' }} title="错误">
            ✕
          </div>
        );
    }
  };

  return (
    <div style={containerStyle}>
      <div style={headerStyle}>
        <button style={primaryButtonStyle} onClick={onOpenFiles}>
          打开文件
        </button>
        <button style={secondaryButtonStyle} onClick={onImportUrl}>
          导入链接
        </button>
      </div>

      <div style={listContainerStyle}>
        {files.length === 0 ? (
          <div style={emptyStateStyle}>
            <div style={emptyIconStyle}>📁</div>
            <div style={emptyTextStyle}>拖拽文件到此处或点击上方按钮导入</div>
          </div>
        ) : (
          files.map((file) => (
            <div
              key={file.id}
              style={{
                ...fileItemStyle,
                ...(selectedFileId === file.id ? selectedFileItemStyle : {}),
              }}
              onClick={() => onSelectFile(file.id)}
              onContextMenu={(e) => handleContextMenu(e, file.id)}
            >
              <div style={fileIconStyle}>
                {file.type === 'video' ? '🎬' : '🎵'}
              </div>
              <div style={fileInfoStyle}>
                <div style={fileNameStyle} title={file.name}>
                  {file.name}
                </div>
                <div style={fileMetaStyle}>
                  {formatDuration(file.duration)}
                </div>
              </div>
              <div style={{ marginLeft: 8 }}>
                {renderStatusIcon(file.status)}
              </div>
            </div>
          ))
        )}
      </div>

      {contextMenu.visible && (
        <div
          ref={menuRef}
          style={{
            ...contextMenuStyle,
            left: contextMenu.x,
            top: contextMenu.y,
          }}
        >
          <div
            style={contextMenuItemStyle}
            onClick={handleRetranscribe}
          >
            重新转写
          </div>
          <div
            style={{ ...contextMenuItemStyle, color: '#ef4444' }}
            onClick={handleDelete}
          >
            删除
          </div>
        </div>
      )}
    </div>
  );
}

const containerStyle: React.CSSProperties = {
  width: 280,
  minWidth: 280,
  height: '100%',
  backgroundColor: '#f8fafc',
  borderRight: '1px solid #e2e8f0',
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
};

const headerStyle: React.CSSProperties = {
  padding: '12px',
  display: 'flex',
  gap: '8px',
  borderBottom: '1px solid #e2e8f0',
};

const primaryButtonStyle: React.CSSProperties = {
  flex: 1,
  padding: '8px 12px',
  backgroundColor: '#3b82f6',
  color: '#fff',
  border: 'none',
  borderRadius: '6px',
  fontSize: '13px',
  cursor: 'pointer',
  fontWeight: 500,
};

const secondaryButtonStyle: React.CSSProperties = {
  flex: 1,
  padding: '8px 12px',
  backgroundColor: '#fff',
  color: '#3b82f6',
  border: '1px solid #3b82f6',
  borderRadius: '6px',
  fontSize: '13px',
  cursor: 'pointer',
  fontWeight: 500,
};

const listContainerStyle: React.CSSProperties = {
  flex: 1,
  overflowY: 'auto',
  padding: '8px',
};

const fileItemStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  padding: '10px 12px',
  borderRadius: '8px',
  cursor: 'pointer',
  marginBottom: '4px',
  transition: 'background-color 0.15s',
};

const selectedFileItemStyle: React.CSSProperties = {
  backgroundColor: '#dbeafe',
};

const fileIconStyle: React.CSSProperties = {
  fontSize: '22px',
  marginRight: '10px',
  flexShrink: 0,
};

const fileInfoStyle: React.CSSProperties = {
  flex: 1,
  minWidth: 0,
};

const fileNameStyle: React.CSSProperties = {
  fontSize: '13px',
  fontWeight: 500,
  color: '#1e293b',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

const fileMetaStyle: React.CSSProperties = {
  fontSize: '11px',
  color: '#94a3b8',
  marginTop: '2px',
};

const emptyStateStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  height: '100%',
  padding: '20px',
  textAlign: 'center',
};

const emptyIconStyle: React.CSSProperties = {
  fontSize: '40px',
  marginBottom: '12px',
  opacity: 0.5,
};

const emptyTextStyle: React.CSSProperties = {
  fontSize: '13px',
  color: '#94a3b8',
  lineHeight: 1.6,
};

const contextMenuStyle: React.CSSProperties = {
  position: 'fixed',
  zIndex: 1000,
  backgroundColor: '#fff',
  border: '1px solid #e2e8f0',
  borderRadius: '8px',
  boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
  padding: '4px',
  minWidth: '120px',
};

const contextMenuItemStyle: React.CSSProperties = {
  padding: '8px 14px',
  fontSize: '13px',
  cursor: 'pointer',
  borderRadius: '4px',
  color: '#374151',
};

export default FileList;