// Real Mac file system via Tauri 2 (@tauri-apps/plugin-fs + @tauri-apps/api/path).
// Needs fs permissions for $DOCUMENT/Quill/** in src-tauri/capabilities.
import type { FileBackend, FsEntry } from './files';
import { join } from './files';

export const APP_FOLDER = 'Quill';

export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export class TauriBackend implements FileBackend {
  private rootPath: string | null = null;
  private fs: typeof import('@tauri-apps/plugin-fs') | null = null;

  private async api() {
    if (!this.fs) this.fs = await import('@tauri-apps/plugin-fs');
    return this.fs;
  }

  async root(): Promise<string> {
    if (this.rootPath) return this.rootPath;
    const { documentDir } = await import('@tauri-apps/api/path');
    const fs = await this.api();
    const root = join(await documentDir(), APP_FOLDER);
    if (!(await fs.exists(root))) await fs.mkdir(root, { recursive: true });
    this.rootPath = root;
    return root;
  }

  async list(dir: string): Promise<FsEntry[]> {
    const fs = await this.api();
    const items = await fs.readDir(dir);
    const out: FsEntry[] = [];
    for (const it of items) {
      if (it.name.startsWith('.') || it.name.endsWith('.saving')) continue;
      const path = join(dir, it.name);
      let size = 0;
      let modified = 0;
      try {
        const st = await fs.stat(path);
        size = it.isDirectory ? await this.dirSize(path) : st.size;
        modified = st.mtime ? new Date(st.mtime).getTime() : 0;
      } catch {
        /* unreadable entry: show with zero size */
      }
      out.push({ name: it.name, path, isDir: it.isDirectory, size, modified });
    }
    return out;
  }

  private async dirSize(dir: string, depth = 0): Promise<number> {
    if (depth > 4) return 0;
    const fs = await this.api();
    let total = 0;
    for (const it of await fs.readDir(dir)) {
      const p = join(dir, it.name);
      if (it.isDirectory) total += await this.dirSize(p, depth + 1);
      else total += (await fs.stat(p)).size;
    }
    return total;
  }

  async readText(path: string) {
    return (await this.api()).readTextFile(path);
  }
  async writeText(path: string, text: string) {
    await (await this.api()).writeTextFile(path, text);
  }
  async remove(path: string, recursive = false) {
    await (await this.api()).remove(path, { recursive });
  }
  async rename(from: string, to: string) {
    await (await this.api()).rename(from, to);
  }
  async mkdir(path: string) {
    await (await this.api()).mkdir(path, { recursive: true });
  }
  async exists(path: string) {
    return (await this.api()).exists(path);
  }
}
