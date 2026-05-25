import { app, shell } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export interface DataDirConfig {
  dataDir: string;
}

export class DataDirManager {
  static getConfigPath(): string {
    return path.join(app.getPath('userData'), 'config.json');
  }

  static loadConfig(): DataDirConfig | null {
    const configPath = this.getConfigPath();
    try {
      if (fs.existsSync(configPath)) {
        const data = fs.readFileSync(configPath, 'utf-8');
        return JSON.parse(data) as DataDirConfig;
      }
    } catch {
      // ignore parse errors
    }
    return null;
  }

  static saveConfig(config: DataDirConfig): void {
    const configPath = this.getConfigPath();
    const configDir = path.dirname(configPath);
    if (!fs.existsSync(configDir)) {
      fs.mkdirSync(configDir, { recursive: true });
    }
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf-8');
  }

  static async getRecommendedPath(): Promise<string> {
    const mountsToCheck = ['/mnt', '/media', '/home'];

    let bestMount = '';
    let bestFree = 0;

    try {
      const { stdout } = await execAsync('df -k --output=target,avail 2>/dev/null');
      const lines = stdout.trim().split('\n').slice(1);

      for (const line of lines) {
        const columns = line.trim().split(/\s+/);
        if (columns.length < 2) continue;

        const availKB = parseInt(columns[columns.length - 1], 10);
        if (isNaN(availKB)) continue;

        const mountPoint = columns.slice(0, -1).join(' ');

        const isPreferred = mountsToCheck.some(
          (m) => mountPoint === m || mountPoint.startsWith(m + '/')
        );
        const isSystem = mountPoint === '/' || mountPoint === '/boot';

        const score = isPreferred && !isSystem ? availKB * 2 : availKB;

        if (score > bestFree) {
          bestFree = score;
          bestMount = mountPoint;
        }
      }
    } catch {
      // fallback to home directory
    }

    const basePath = bestMount || app.getPath('home');
    return path.join(basePath, 'TransWizardData');
  }

  static async checkWritePermission(dirPath: string): Promise<boolean> {
    try {
      await fs.promises.access(dirPath, fs.constants.W_OK);

      const testFile = path.join(dirPath, `.write-test-${Date.now()}`);
      await fs.promises.writeFile(testFile, 'test');
      await fs.promises.unlink(testFile);
      return true;
    } catch {
      return false;
    }
  }

  static async migrateData(oldDir: string, newDir: string): Promise<void> {
    await fs.promises.cp(oldDir, newDir, { recursive: true });
    await fs.promises.rm(oldDir, { recursive: true, force: true });
  }

  static async openInExplorer(dirPath: string): Promise<void> {
    await shell.openPath(dirPath);
  }

  static async ensureDirectories(dataDir: string): Promise<void> {
    const subdirs = ['models', 'transcripts', 'temp', 'downloads', 'logs'];

    for (const subdir of subdirs) {
      const dirPath = path.join(dataDir, subdir);
      await fs.promises.mkdir(dirPath, { recursive: true });
    }
  }
}