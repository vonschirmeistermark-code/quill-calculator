// Browser fallback: keeps the same folder tree in localStorage so the
// file browser works in `npm run dev` without Tauri.
import { MemoryBackend } from './files';

const KEY = 'quill.fs.v1';

export class LocalStorageBackend extends MemoryBackend {
  constructor() {
    super('/My Documents');
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const s = JSON.parse(raw);
        this.dirs = new Set(s.dirs);
        this.files = new Map(s.files);
      }
    } catch {
      /* start empty */
    }
  }
  private persist() {
    localStorage.setItem(KEY, JSON.stringify({ dirs: [...this.dirs], files: [...this.files] }));
  }
  async writeText(p: string, t: string) {
    await super.writeText(p, t);
    this.persist();
  }
  async remove(p: string, r?: boolean) {
    await super.remove(p, r);
    this.persist();
  }
  async rename(a: string, b: string) {
    await super.rename(a, b);
    this.persist();
  }
  async mkdir(p: string) {
    await super.mkdir(p);
    this.persist();
  }
}
