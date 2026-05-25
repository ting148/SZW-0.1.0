import { dialog } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { spawn } from 'child_process';
import ffmpegStatic from 'ffmpeg-static';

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

export const MEDIA_EXTENSIONS = [
  '.mp4', '.mov', '.avi', '.mkv', '.wmv', '.flv',
  '.mp3', '.wav', '.flac', '.aac', '.ogg',
];

const VIDEO_EXTENSIONS = new Set(['.mp4', '.mov', '.avi', '.mkv', '.wmv', '.flv']);
const AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.flac', '.aac', '.ogg']);

function isMediaFile(filePath: string): boolean {
  const ext = path.extname(filePath).toLowerCase();
  return MEDIA_EXTENSIONS.includes(ext);
}

function getFileType(filePath: string): 'video' | 'audio' {
  const ext = path.extname(filePath).toLowerCase();
  return VIDEO_EXTENSIONS.has(ext) ? 'video' : 'audio';
}

function getFfprobePath(): string {
  const ffmpegPath = typeof ffmpegStatic === 'string' ? ffmpegStatic : (ffmpegStatic as unknown as string);
  if (ffmpegPath) {
    const ffprobeName = process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe';
    const candidate = path.join(path.dirname(ffmpegPath), ffprobeName);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe';
}

export async function openFileDialog(): Promise<string[]> {
  const result = await dialog.showOpenDialog({
    title: '选择媒体文件',
    filters: [
      {
        name: '媒体文件',
        extensions: MEDIA_EXTENSIONS.map((ext) => ext.replace('.', '')),
      },
    ],
    properties: ['openFile', 'multiSelections'],
  });

  if (result.canceled || result.filePaths.length === 0) {
    return [];
  }

  return result.filePaths;
}

export async function filterMediaFiles(paths: string[]): Promise<string[]> {
  const result: string[] = [];

  async function scanDirectory(dirPath: string): Promise<void> {
    try {
      const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dirPath, entry.name);
        if (entry.isDirectory()) {
          await scanDirectory(fullPath);
        } else if (entry.isFile() && isMediaFile(fullPath)) {
          result.push(fullPath);
        }
      }
    } catch {
      return;
    }
  }

  for (const filePath of paths) {
    try {
      const stat = await fs.promises.stat(filePath);
      if (stat.isDirectory()) {
        await scanDirectory(filePath);
      } else if (stat.isFile() && isMediaFile(filePath)) {
        result.push(filePath);
      }
    } catch {
      continue;
    }
  }

  return result;
}

export async function createImportedFile(filePath: string): Promise<ImportedFile> {
  const name = path.basename(filePath);
  const type = getFileType(filePath);
  const id = crypto.randomUUID();

  const file: ImportedFile = {
    id,
    name,
    path: filePath,
    type,
    duration: null,
    status: 'pending',
    hasSubtitles: null,
    transcriptPath: null,
  };

  try {
    const duration = await getDuration(filePath);
    file.duration = duration;
  } catch {
    file.duration = null;
  }

  return file;
}

function getDuration(filePath: string): Promise<number | null> {
  return new Promise((resolve) => {
    const ffprobePath = getFfprobePath();
    const args = [
      '-v', 'quiet',
      '-print_format', 'json',
      '-show_format',
      filePath,
    ];

    const proc = spawn(ffprobePath, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (data: Buffer) => {
      stdout += data.toString('utf-8');
    });

    proc.stderr.on('data', (data: Buffer) => {
      stderr += data.toString('utf-8');
    });

    proc.on('close', (code) => {
      if (code !== 0) {
        resolve(null);
        return;
      }

      try {
        const parsed = JSON.parse(stdout);
        const durationStr = parsed?.format?.duration;
        if (durationStr) {
          const duration = parseFloat(durationStr);
          resolve(isNaN(duration) ? null : duration);
        } else {
          resolve(null);
        }
      } catch {
        resolve(null);
      }
    });

    proc.on('error', () => {
      resolve(null);
    });
  });
}

export async function downloadFromUrl(
  url: string,
  outputDir: string,
  onProgress: (progress: number, status: string) => void
): Promise<string> {
  return new Promise((resolve, reject) => {
    const ytDlpPath = 'yt-dlp';
    const args = [
      '--extract-audio',
      '--audio-format', 'mp3',
      '--no-playlist',
      '--output', path.join(outputDir, '%(title)s.%(ext)s'),
      url,
    ];

    const proc = spawn(ytDlpPath, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stderr = '';
    let outputFilePath = '';

    proc.stdout.on('data', (data: Buffer) => {
      const text = data.toString('utf-8');
      const mergedMatch = text.match(/\[Merger\]\s+.*->\s+(.+)/);
      if (mergedMatch) {
        outputFilePath = mergedMatch[1].trim();
      }
      const ffmpegMatch = text.match(/\[ExtractAudio\]\s+.*->\s+(.+)/);
      if (ffmpegMatch) {
        outputFilePath = ffmpegMatch[1].trim();
      }
    });

    proc.stderr.on('data', (data: Buffer) => {
      const text = data.toString('utf-8');
      stderr += text;

      const progressMatch = text.match(/\[download\]\s+(\d+\.?\d*)%/);
      if (progressMatch) {
        const progress = parseFloat(progressMatch[1]);
        if (!isNaN(progress)) {
          onProgress(progress, '下载中...');
        }
      }

      const destMatch = text.match(/\[download\]\s+Destination:\s+(.+)/);
      if (destMatch) {
        outputFilePath = destMatch[1].trim();
      }
    });

    proc.on('close', (code) => {
      if (code !== 0) {
        const commandHint = stderr.includes('command not found') || stderr.includes('not recognized')
          ? 'yt-dlp 未安装，请先安装 yt-dlp'
          : `yt-dlp 退出码: ${code}`;
        reject(new Error(commandHint));
        return;
      }

      if (!outputFilePath) {
        reject(new Error('未能获取输出文件路径'));
        return;
      }

      if (fs.existsSync(outputFilePath)) {
        onProgress(100, '完成');
        resolve(outputFilePath);
      } else {
        const mp3Path = outputFilePath.replace(/\.[^.]+$/, '.mp3');
        if (fs.existsSync(mp3Path)) {
          onProgress(100, '完成');
          resolve(mp3Path);
        } else {
          reject(new Error(`文件未生成: ${outputFilePath}`));
        }
      }
    });

    proc.on('error', (err) => {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        reject(new Error('yt-dlp 未安装，请先安装 yt-dlp'));
      } else {
        reject(new Error(`启动 yt-dlp 失败: ${err.message}`));
      }
    });
  });
}