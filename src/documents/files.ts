// File system access. "My Documents" is a real folder on the Mac:
// ~/Documents/Quill by default. Folders inside it show in the browser.
import { DOC_EXT, nameFromPath, parse, serialize, validateFileName } from './format';
import type { Doc } from '../state/model';

export interface FsEntry {
  name: string; // display name (no extension for documents)
  path: string; // absolute (or backend-relative) path
  isDir: boolean;
  size: number; // bytes; folders = total of contents
  modified: number; // ms epoch
}

export interface FileBackend {
  root(): Promise<string>;
  list(dir: string): Promise<FsEntry[]>;
  readText(path: string): Promise<string>;
  writeText(path: string, text: string): Promise<void>;
  remove(path: string, recursive?: boolean): Promise<void>;
  rename(from: string, to: string): Promise<void>;
  mkdir(path: string): Promise<void>;
  exists(path: string): Promise<boolean>;
}

export function join(dir: string, name: string): string {
  return dir.replace(/\/+$/, '') + '/' + name;
}
export function parentOf(path: string): string {
  const i = path.replace(/\/+$/, '').lastIndexOf('/');
  return i <= 0 ? '/' : path.slice(0, i);
}

/** High-level operations used by the menus. */
export class DocumentFiles {
  constructor(public backend: FileBackend) {}

  async listFolder(dir?: string): Promise<FsEntry[]> {
    const d = dir ?? (await this.backend.root());
    const entries = await this.backend.list(d);
    return entries
      .filter((e) => e.isDir || e.path.endsWith(DOC_EXT))
      .map((e) => (e.isDir ? e : { ...e, name: nameFromPath(e.path) }));
  }

  async open(path: string): Promise<Doc> {
    const text = await this.backend.readText(path);
    return { ...parse(text), name: nameFromPath(path), path, dirty: false };
  }

  /** Save to an existing path (doc ▸ File ▸ Save). Writes to a temp file first so a crash can't corrupt the doc. */
  async save(doc: Doc, path: string): Promise<void> {
    const tmp = path + '.saving';
    await this.backend.writeText(tmp, serialize(doc));
    await this.backend.rename(tmp, path);
  }

  /** Save As: returns the final path. Throws if the name is invalid or exists and overwrite is false. */
  async saveAs(doc: Doc, folder: string, name: string, overwrite = false): Promise<string> {
    const err = validateFileName(name);
    if (err) throw new Error(err);
    const path = join(folder, name.trim() + DOC_EXT);
    if (!overwrite && (await this.backend.exists(path))) throw new ExistsError(path);
    const copy = { ...doc, name: name.trim() };
    await this.save(copy, path);
    return path;
  }

  async newFolder(parent: string, name: string): Promise<string> {
    const err = validateFileName(name);
    if (err) throw new Error(err);
    const path = join(parent, name.trim());
    if (await this.backend.exists(path)) throw new ExistsError(path);
    await this.backend.mkdir(path);
    return path;
  }

  async rename(entry: FsEntry, newName: string): Promise<string> {
    const err = validateFileName(newName);
    if (err) throw new Error(err);
    const to = join(parentOf(entry.path), newName.trim() + (entry.isDir ? '' : DOC_EXT));
    if (to === entry.path) return to;
    if (await this.backend.exists(to)) throw new ExistsError(to);
    await this.backend.rename(entry.path, to);
    return to;
  }

  async remove(entry: FsEntry) {
    await this.backend.remove(entry.path, entry.isDir);
  }

  async copy(entry: FsEntry, destFolder: string): Promise<string> {
    if (entry.isDir) throw new Error('Copying folders is not supported yet.');
    let base = entry.name;
    let to = join(destFolder, base + DOC_EXT);
    for (let n = 1; await this.backend.exists(to); n++) to = join(destFolder, `${base}(${n})${DOC_EXT}`);
    await this.backend.writeText(to, await this.backend.readText(entry.path));
    return to;
  }

  async move(entry: FsEntry, destFolder: string): Promise<string> {
    const to = join(destFolder, entry.path.split('/').pop()!);
    if (await this.backend.exists(to)) throw new ExistsError(to);
    await this.backend.rename(entry.path, to);
    return to;
  }

  /** Recent documents (home ▸ Documents ▸ Recent), newest first. */
  async recent(limit = 10): Promise<FsEntry[]> {
    const out: FsEntry[] = [];
    const walk = async (dir: string, depth: number) => {
      for (const e of await this.listFolder(dir)) {
        if (e.isDir) {
          if (depth < 4) await walk(e.path, depth + 1);
        } else out.push(e);
      }
    };
    await walk(await this.backend.root(), 0);
    return out.sort((a, b) => b.modified - a.modified).slice(0, limit);
  }
}

export class ExistsError extends Error {
  constructor(public path: string) {
    super('A file with this name already exists.');
  }
}

// ---------------- In-memory backend (tests, browser preview) ----------------
export class MemoryBackend implements FileBackend {
  files = new Map<string, { text: string; modified: number }>();
  dirs = new Set<string>();
  constructor(private rootPath = '/My Documents') {
    this.dirs.add(rootPath);
  }
  async root() {
    return this.rootPath;
  }
  async list(dir: string): Promise<FsEntry[]> {
    if (!this.dirs.has(dir)) throw new Error('Folder not found');
    const out: FsEntry[] = [];
    for (const d of this.dirs) if (d !== dir && parentOf(d) === dir) out.push({ name: d.split('/').pop()!, path: d, isDir: true, size: this.sizeOf(d), modified: 0 });
    for (const [p, f] of this.files) if (parentOf(p) === dir) out.push({ name: p.split('/').pop()!, path: p, isDir: false, size: f.text.length, modified: f.modified });
    return out;
  }
  private sizeOf(dir: string) {
    let s = 0;
    for (const [p, f] of this.files) if (p.startsWith(dir + '/')) s += f.text.length;
    return s;
  }
  async readText(path: string) {
    const f = this.files.get(path);
    if (!f) throw new Error('File not found');
    return f.text;
  }
  async writeText(path: string, text: string) {
    if (!this.dirs.has(parentOf(path))) throw new Error('Folder not found');
    this.files.set(path, { text, modified: Date.now() });
  }
  async remove(path: string, recursive = false) {
    if (this.dirs.has(path)) {
      const kids = [...this.files.keys(), ...this.dirs].filter((p) => p.startsWith(path + '/'));
      if (kids.length && !recursive) throw new Error('Folder not empty');
      kids.forEach((k) => (this.files.delete(k), this.dirs.delete(k)));
      this.dirs.delete(path);
    } else this.files.delete(path);
  }
  async rename(from: string, to: string) {
    if (this.files.has(from)) {
      this.files.set(to, this.files.get(from)!);
      this.files.delete(from);
    } else if (this.dirs.has(from)) {
      for (const d of [...this.dirs]) if (d === from || d.startsWith(from + '/')) (this.dirs.delete(d), this.dirs.add(to + d.slice(from.length)));
      for (const [p, f] of [...this.files]) if (p.startsWith(from + '/')) (this.files.delete(p), this.files.set(to + p.slice(from.length), f));
    } else throw new Error('Not found');
  }
  async mkdir(path: string) {
    this.dirs.add(path);
  }
  async exists(path: string) {
    return this.files.has(path) || this.dirs.has(path);
  }
}
