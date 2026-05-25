import React from 'react';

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

interface TranscriptionViewProps {
  result: TranscriptionResult;
}

const SPEAKER_COLORS = [
  '#2563eb',
  '#dc2626',
  '#16a34a',
  '#9333ea',
  '#ea580c',
  '#0891b2',
  '#c026d3',
  '#65a30d',
];

function getSpeakerColor(speaker: string): string {
  const match = speaker.match(/\d+/);
  if (match) {
    const index = parseInt(match[0], 10) - 1;
    return SPEAKER_COLORS[index % SPEAKER_COLORS.length];
  }
  return SPEAKER_COLORS[0];
}

function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatDuration(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = Math.floor(totalSeconds % 60);
  return `${m}分${s}秒`;
}

function TranscriptionView({ result }: TranscriptionViewProps): React.ReactElement {
  const { segments, language, duration } = result;

  if (!segments || segments.length === 0) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '14px' }}>
        暂无转写内容
      </div>
    );
  }

  return (
    <div style={{ padding: '24px' }}>
      <div style={{ fontSize: '14px', color: '#6b7280', marginBottom: '16px' }}>
        语言: {language || '未知'} | 时长: {formatDuration(duration)} | {segments.length} 个段落
      </div>
      {segments.map((seg, idx) => {
        const color = getSpeakerColor(seg.speaker);
        return (
          <div
            key={idx}
            style={{
              marginBottom: '12px',
              padding: '12px 16px',
              backgroundColor: '#f9fafb',
              borderRadius: '8px',
              borderLeft: `3px solid ${color}`,
            }}
          >
            {seg.speaker && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                <span
                  style={{
                    display: 'inline-block',
                    padding: '2px 10px',
                    borderRadius: '9999px',
                    backgroundColor: color,
                    color: '#ffffff',
                    fontSize: '12px',
                    fontWeight: 600,
                  }}
                >
                  {seg.speaker}
                </span>
                <span style={{ fontSize: '12px', color: '#9ca3af' }}>
                  {formatTime(seg.startTime)} - {formatTime(seg.endTime)}
                </span>
              </div>
            )}
            {!seg.speaker && (
              <div style={{ marginBottom: '6px' }}>
                <span style={{ fontSize: '12px', color: '#9ca3af' }}>
                  {formatTime(seg.startTime)} - {formatTime(seg.endTime)}
                </span>
              </div>
            )}
            <div style={{ fontSize: '14px', color: '#374151', lineHeight: 1.6 }}>{seg.text}</div>
          </div>
        );
      })}
    </div>
  );
}

export type { TranscriptionSegment, TranscriptionResult };
export { TranscriptionView, getSpeakerColor, formatTime, formatDuration };