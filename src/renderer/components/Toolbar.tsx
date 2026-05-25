import React from 'react';

export interface ToolbarProps {
  onOpenFiles: () => void;
  onImportUrl: () => void;
  onExportTxt: () => void;
  onOpenSettings: () => void;
  hasTranscription: boolean;
}

function Toolbar({
  onOpenFiles,
  onImportUrl,
  onExportTxt,
  onOpenSettings,
  hasTranscription,
}: ToolbarProps): React.ReactElement {
  return (
    <div style={toolbarStyle}>
      <button style={toolbarButtonStyle} onClick={onOpenFiles} title="打开文件 (Ctrl+O)">
        <span style={iconStyle}>📂</span>
        <span style={labelStyle}>打开文件</span>
      </button>
      <button style={toolbarButtonStyle} onClick={onImportUrl} title="导入链接 (Ctrl+L)">
        <span style={iconStyle}>🔗</span>
        <span style={labelStyle}>导入链接</span>
      </button>
      <div style={separatorStyle} />
      <button
        style={{
          ...toolbarButtonStyle,
          ...(!hasTranscription ? disabledButtonStyle : {}),
        }}
        onClick={onExportTxt}
        disabled={!hasTranscription}
        title="导出 TXT (Ctrl+S)"
      >
        <span style={iconStyle}>💾</span>
        <span style={labelStyle}>导出 TXT</span>
      </button>
      <div style={separatorStyle} />
      <button style={toolbarButtonStyle} onClick={onOpenSettings} title="设置">
        <span style={iconStyle}>⚙️</span>
        <span style={labelStyle}>设置</span>
      </button>
    </div>
  );
}

const toolbarStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  height: 40,
  padding: '0 8px',
  backgroundColor: '#f5f5f5',
  borderBottom: '1px solid #e0e0e0',
  flexShrink: 0,
  gap: 2,
};

const toolbarButtonStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 4,
  padding: '4px 12px',
  height: 28,
  border: '1px solid transparent',
  borderRadius: 4,
  backgroundColor: 'transparent',
  cursor: 'pointer',
  fontSize: 13,
  color: '#374151',
  transition: 'background-color 0.15s, border-color 0.15s',
};

const disabledButtonStyle: React.CSSProperties = {
  opacity: 0.4,
  cursor: 'not-allowed',
};

const iconStyle: React.CSSProperties = {
  fontSize: 14,
  lineHeight: 1,
};

const labelStyle: React.CSSProperties = {
  fontSize: 13,
  lineHeight: 1,
};

const separatorStyle: React.CSSProperties = {
  width: 1,
  height: 20,
  backgroundColor: '#d0d0d0',
  margin: '0 4px',
};

export default Toolbar;