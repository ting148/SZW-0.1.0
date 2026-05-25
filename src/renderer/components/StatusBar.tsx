import React from 'react';

export interface StatusBarProps {
  status: string;
  progress: number | null;
  isProcessing: boolean;
}

function StatusBar({
  status,
  progress,
  isProcessing,
}: StatusBarProps): React.ReactElement {
  return (
    <div style={statusBarStyle}>
      <div style={leftStyle}>
        <span style={statusTextStyle}>
          {isProcessing && (
            <span style={spinnerStyle}>⟳ </span>
          )}
          {status}
        </span>
      </div>
      {isProcessing && progress !== null && (
        <div style={progressContainerStyle}>
          <div style={progressTrackStyle}>
            <div
              style={{
                ...progressFillStyle,
                width: `${Math.min(Math.max(progress * 100, 0), 100)}%`,
              }}
            />
          </div>
          <span style={progressTextStyle}>
            {Math.round(progress * 100)}%
          </span>
        </div>
      )}
    </div>
  );
}

const statusBarStyle: React.CSSProperties = {
  position: 'fixed',
  bottom: 0,
  left: 0,
  right: 0,
  height: 28,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '0 12px',
  backgroundColor: '#f5f5f5',
  borderTop: '1px solid #e0e0e0',
  zIndex: 100,
};

const leftStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  flex: 1,
};

const statusTextStyle: React.CSSProperties = {
  fontSize: 12,
  color: '#6b7280',
};

const spinnerStyle: React.CSSProperties = {
  display: 'inline-block',
  fontSize: 12,
};

const progressContainerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
};

const progressTrackStyle: React.CSSProperties = {
  width: 120,
  height: 6,
  backgroundColor: '#e5e7eb',
  borderRadius: 3,
  overflow: 'hidden',
};

const progressFillStyle: React.CSSProperties = {
  height: '100%',
  backgroundColor: '#3b82f6',
  borderRadius: 3,
  transition: 'width 0.3s ease',
};

const progressTextStyle: React.CSSProperties = {
  fontSize: 11,
  color: '#6b7280',
  minWidth: 32,
  textAlign: 'right',
};

export default StatusBar;