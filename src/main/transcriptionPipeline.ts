import * as path from 'path';
import * as fs from 'fs';
import { spawn, execFile } from 'child_process';
import ffmpegStatic from 'ffmpeg-static';

export interface TranscriptionSegment {
  speaker: string;
  text: string;
  startTime: number;
  endTime: number;
}

export interface TranscriptionResult {
  segments: TranscriptionSegment[];
  language: string;
  duration: number;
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

function getFfmpegPath(): string {
  if (typeof ffmpegStatic === 'string' && ffmpegStatic) {
    return ffmpegStatic;
  }
  return process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
}

function getPythonScriptPath(scriptName: string): string {
  return path.join(__dirname, '..', '..', 'python', scriptName);
}

function execFileAsync(command: string, args: string[]): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(command, args, { maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        reject(error);
        return;
      }
      resolve({ stdout, stderr });
    });
  });
}

export class TranscriptionPipeline {
  static async checkSubtitles(filePath: string): Promise<boolean> {
    const ffprobePath = getFfprobePath();
    const args = [
      '-v', 'quiet',
      '-print_format', 'json',
      '-show_streams',
      filePath,
    ];

    const { stdout } = await execFileAsync(ffprobePath, args);

    try {
      const data = JSON.parse(stdout);
      const streams: Array<{ codec_type: string }> = data?.streams || [];
      return streams.some((s) => s.codec_type === 'subtitle');
    } catch {
      return false;
    }
  }

  static async extractSubtitles(filePath: string, outputPath: string): Promise<string> {
    const scriptPath = getPythonScriptPath('subtitle_extractor.py');

    return new Promise((resolve, reject) => {
      const proc = spawn('python3', [scriptPath, '--input', filePath, '--output', outputPath], {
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
          reject(new Error(`字幕提取失败 (exit code ${code}): ${stderr}`));
          return;
        }

        try {
          const result = JSON.parse(stdout);
          if (result.status === 'no_subtitle' || result.status === 'error') {
            reject(new Error(result.message || '未找到字幕'));
            return;
          }

          if (fs.existsSync(outputPath)) {
            const text = fs.readFileSync(outputPath, 'utf-8');
            resolve(text);
          } else {
            resolve(result.text || '');
          }
        } catch (parseErr) {
          reject(new Error(`字幕提取结果解析失败: ${(parseErr as Error).message}`));
        }
      });

      proc.on('error', (err) => {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
          try {
            const proc2 = spawn('python', [scriptPath, '--input', filePath, '--output', outputPath], {
              stdio: ['ignore', 'pipe', 'pipe'],
            });

            let stdout2 = '';
            let stderr2 = '';

            proc2.stdout.on('data', (data: Buffer) => {
              stdout2 += data.toString('utf-8');
            });

            proc2.stderr.on('data', (data: Buffer) => {
              stderr2 += data.toString('utf-8');
            });

            proc2.on('close', (code2) => {
              if (code2 !== 0) {
                reject(new Error(`字幕提取失败 (exit code ${code2}): ${stderr2}`));
                return;
              }

              try {
                const result = JSON.parse(stdout2);
                if (result.status === 'no_subtitle' || result.status === 'error') {
                  reject(new Error(result.message || '未找到字幕'));
                  return;
                }

                if (fs.existsSync(outputPath)) {
                  const text = fs.readFileSync(outputPath, 'utf-8');
                  resolve(text);
                } else {
                  resolve(result.text || '');
                }
              } catch (parseErr) {
                reject(new Error(`字幕提取结果解析失败: ${(parseErr as Error).message}`));
              }
            });

            proc2.on('error', (err2) => {
              reject(new Error(`Python 未安装或无法启动: ${err2.message}`));
            });
          } catch {
            reject(new Error(`Python 未安装或无法启动: ${err.message}`));
          }
        } else {
          reject(new Error(`启动字幕提取失败: ${err.message}`));
        }
      });
    });
  }

  static async extractAudio(filePath: string, outputPath: string): Promise<string> {
    const ffmpegPath = getFfmpegPath();
    const args = [
      '-i', filePath,
      '-vn',
      '-acodec', 'pcm_s16le',
      '-ar', '16000',
      '-ac', '1',
      outputPath,
      '-y',
    ];

    const outputDir = path.dirname(outputPath);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    await execFileAsync(ffmpegPath, args);

    if (!fs.existsSync(outputPath)) {
      throw new Error('音频提取失败：输出文件未生成');
    }

    return outputPath;
  }

  static async runTranscription(
    audioPath: string,
    modelDir: string,
    outputPath: string,
    onProgress: (progress: number) => void
  ): Promise<TranscriptionResult> {
    const scriptPath = getPythonScriptPath('transcribe.py');

    return new Promise((resolve, reject) => {
      const spawnPython = (pythonCmd: string) => {
        const proc = spawn(pythonCmd, [
          scriptPath,
          '--audio', audioPath,
          '--model-dir', modelDir,
          '--output', outputPath,
        ], {
          stdio: ['ignore', 'pipe', 'pipe'],
        });

        let stderr = '';

        proc.stdout.on('data', (data: Buffer) => {
          const text = data.toString('utf-8');
          const lines = text.split('\n').filter((l) => l.trim());
          for (const line of lines) {
            const match = line.match(/^PROGRESS:(\d+)$/);
            if (match) {
              const progress = parseInt(match[1], 10);
              if (!isNaN(progress) && progress >= 0 && progress <= 100) {
                onProgress(progress);
              }
            }
          }
        });

        proc.stderr.on('data', (data: Buffer) => {
          stderr += data.toString('utf-8');
        });

        proc.on('close', (code) => {
          if (code !== 0) {
            reject(new Error(`转录失败 (exit code ${code}): ${stderr}`));
            return;
          }

          if (!fs.existsSync(outputPath)) {
            reject(new Error('转录失败：输出文件未生成'));
            return;
          }

          try {
            const jsonContent = fs.readFileSync(outputPath, 'utf-8');
            const result: TranscriptionResult = JSON.parse(jsonContent);
            resolve(result);
          } catch (parseErr) {
            reject(new Error(`转录结果解析失败: ${(parseErr as Error).message}`));
          }
        });

        proc.on('error', (err) => {
          reject(err);
        });
      };

      const handlePythonError = (err: Error) => {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
          try {
            spawnPython('python');
          } catch {
            reject(new Error('Python 未安装或无法启动'));
          }
        } else {
          reject(new Error(`启动转录失败: ${err.message}`));
        }
      };

      try {
        const proc = spawn('python3', [
          scriptPath,
          '--audio', audioPath,
          '--model-dir', modelDir,
          '--output', outputPath,
        ], {
          stdio: ['ignore', 'pipe', 'pipe'],
        });

        let stderr = '';

        proc.stdout.on('data', (data: Buffer) => {
          const text = data.toString('utf-8');
          const lines = text.split('\n').filter((l) => l.trim());
          for (const line of lines) {
            const match = line.match(/^PROGRESS:(\d+)$/);
            if (match) {
              const progress = parseInt(match[1], 10);
              if (!isNaN(progress) && progress >= 0 && progress <= 100) {
                onProgress(progress);
              }
            }
          }
        });

        proc.stderr.on('data', (data: Buffer) => {
          stderr += data.toString('utf-8');
        });

        proc.on('close', (code) => {
          if (code !== 0) {
            reject(new Error(`转录失败 (exit code ${code}): ${stderr}`));
            return;
          }

          if (!fs.existsSync(outputPath)) {
            reject(new Error('转录失败：输出文件未生成'));
            return;
          }

          try {
            const jsonContent = fs.readFileSync(outputPath, 'utf-8');
            const result: TranscriptionResult = JSON.parse(jsonContent);
            resolve(result);
          } catch (parseErr) {
            reject(new Error(`转录结果解析失败: ${(parseErr as Error).message}`));
          }
        });

        proc.on('error', handlePythonError);
      } catch (initErr) {
        handlePythonError(initErr as Error);
      }
    });
  }

  static async processFile(
    filePath: string,
    fileId: string,
    dataDir: string,
    onProgress: (progress: number, stage: string) => void
  ): Promise<TranscriptionResult> {
    onProgress(0, 'detecting');

    const hasSubtitles = await TranscriptionPipeline.checkSubtitles(filePath);
    onProgress(10, 'detecting');

    if (hasSubtitles) {
      onProgress(0, 'extracting_subtitles');

      const subtitlesDir = path.join(dataDir, 'subtitles');
      if (!fs.existsSync(subtitlesDir)) {
        fs.mkdirSync(subtitlesDir, { recursive: true });
      }
      const subtitleOutput = path.join(subtitlesDir, `${fileId}.txt`);

      try {
        const subtitleText = await TranscriptionPipeline.extractSubtitles(filePath, subtitleOutput);
        onProgress(100, 'extracting_subtitles');

        const result: TranscriptionResult = {
          segments: [{
            speaker: '',
            text: subtitleText,
            startTime: 0,
            endTime: 0,
          }],
          language: '',
          duration: 0,
        };

        const transcriptsDir = path.join(dataDir, 'transcripts');
        if (!fs.existsSync(transcriptsDir)) {
          fs.mkdirSync(transcriptsDir, { recursive: true });
        }
        const transcriptPath = path.join(transcriptsDir, `${fileId}.json`);
        fs.writeFileSync(transcriptPath, JSON.stringify(result, null, 2), 'utf-8');

        return result;
      } catch {
        onProgress(10, 'extracting_audio');
      }
    } else {
      onProgress(10, 'extracting_audio');
    }

    const audioDir = path.join(dataDir, 'audio');
    if (!fs.existsSync(audioDir)) {
      fs.mkdirSync(audioDir, { recursive: true });
    }
    const audioOutput = path.join(audioDir, `${fileId}.wav`);

    await TranscriptionPipeline.extractAudio(filePath, audioOutput);
    onProgress(20, 'transcribing');

    const transcriptsDir = path.join(dataDir, 'transcripts');
    if (!fs.existsSync(transcriptsDir)) {
      fs.mkdirSync(transcriptsDir, { recursive: true });
    }
    const transcriptOutput = path.join(transcriptsDir, `${fileId}.json`);

    const modelDir = path.join(dataDir, 'models');

    const result = await TranscriptionPipeline.runTranscription(
      audioOutput,
      modelDir,
      transcriptOutput,
      (progress) => {
        const mappedProgress = 20 + Math.floor(progress * 0.8);
        onProgress(Math.min(mappedProgress, 100), 'transcribing');
      }
    );

    return result;
  }
}