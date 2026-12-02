// My Documents: a folder tree of the .qdoc files in ~/Documents/Quill.
import type { BrowseRow, MenuItem } from "./model";
import { getState, setState } from "./store";
import { goHome, openMenu, showDialog, showError } from "./actions";
import { docFiles, newDoc, openDocPath, renameRecent } from "./documents";
import { parentOf, type FsEntry } from "../documents/files";
import { validateFileName } from "../documents/format";

function sortEntries(list: FsEntry[], sort: "name" | "size" | "date"): FsEntry[] {
  return list.slice().sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
    if (sort === "size") return b.size - a.size || a.name.localeCompare(b.name);
    if (sort === "date") return b.modified - a.modified || a.name.localeCompare(b.name);
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
  });
}

/** Re-read the folder tree. Keeps the selection on `selectPath` if given. */
export async function refreshBrowse(selectPath?: string) {
  const f = docFiles();
  const { expanded, sort } = getState().browse;
  setState((s) => ({ ...s, browse: { ...s.browse, loading: true } }));
  const root = await f.backend.root();
  const rows: BrowseRow[] = [];
  let rootSize = 0;
  const walk = async (dir: string, depth: number) => {
    let entries: FsEntry[] = [];
    try {
      entries = sortEntries(await f.listFolder(dir), sort);
    } catch {
      /* folder vanished */
    }
    for (const e of entries) {
      if (depth === 1) rootSize += e.size;
      const open = e.isDir && expanded.includes(e.path);
      rows.push({ path: e.path, name: e.name, isDir: e.isDir, size: e.size, modified: e.modified, depth, open: e.isDir ? open : undefined });
      if (open) await walk(e.path, depth + 1);
    }
  };
  await walk(root, 1);
  rows.unshift({ path: root, name: "My Documents", isDir: true, size: rootSize, modified: 0, depth: 0, open: true });
  setState((s) => {
    const keep = selectPath ?? s.browse.rows[s.browse.sel]?.path;
    const at = keep ? rows.findIndex((r) => r.path === keep) : -1;
    const sel = at >= 0 ? at : Math.min(s.browse.sel, rows.length - 1);
    return { ...s, browse: { ...s.browse, rows, sel: Math.max(0, sel), loading: false } };
  });
}

/** Home ▸ 2 Browse, doc ▸ File ▸ Open. Selects the open document if there is one. */
export function browse() {
  const s = getState();
  const docPath = s.doc?.path;
  const expanded = new Set(s.browse.expanded);
  if (docPath) {
    // open the folders leading to the current document
    for (let p = parentOf(docPath); p.length > 1 && p.includes("/"); p = parentOf(p)) expanded.add(p);
  }
  setState((st) => ({ ...st, view: "browse", menu: null, browse: { ...st.browse, expanded: [...expanded] } }));
  void refreshBrowse(docPath);
}

const selRow = () => {
  const b = getState().browse;
  return b.rows[b.sel] as BrowseRow | undefined;
};

/** Folder that new things go into: the selected folder, or the folder of the selected file. */
const targetFolder = () => {
  const r = selRow();
  if (!r) return getState().browse.rows[0]?.path ?? "/";
  return r.isDir ? r.path : parentOf(r.path);
};

function setExpanded(path: string, open: boolean) {
  setState((s) => {
    const set = new Set(s.browse.expanded);
    if (open) set.add(path);
    else set.delete(path);
    return { ...s, browse: { ...s.browse, expanded: [...set] } };
  });
  void refreshBrowse(path);
}

function openRow() {
  const r = selRow();
  if (!r) return;
  if (r.isDir) {
    if (r.depth === 0) return;
    return setExpanded(r.path, !r.open);
  }
  void openDocPath(r.path);
}

const asEntry = (r: BrowseRow): FsEntry => ({ name: r.name, path: r.path, isDir: r.isDir, size: r.size, modified: r.modified });
const fail = (title: string) => (e: unknown) => showError(e instanceof Error ? e.message : String(e), title);

function newFolder() {
  const parent = targetFolder();
  showDialog({
    kind: "prompt",
    title: "New Folder",
    label: "Folder Name:",
    value: "",
    onOk: async (name) => {
      try {
        const path = await docFiles().newFolder(parent, name);
        if (parent !== getState().browse.rows[0]?.path) setExpanded(parent, true);
        await refreshBrowse(path);
      } catch (e) {
        fail("New Folder")(e);
      }
    },
  });
}

function renameRow() {
  const r = selRow();
  if (!r || r.depth === 0) return;
  showDialog({
    kind: "prompt",
    title: "Rename",
    label: "New Name:",
    value: r.name,
    onOk: async (name) => {
      const bad = validateFileName(name);
      if (bad) return showError(bad, "Rename");
      try {
        const to = await docFiles().rename(asEntry(r), name);
        renameRecent(r.path, to);
        // keep the open document pointing at its file
        setState((s) => {
          const p = s.doc?.path;
          if (!p || !(p === r.path || p.startsWith(r.path + "/"))) return s;
          const path = to + p.slice(r.path.length);
          return { ...s, doc: { ...s.doc!, path, name: p === r.path ? name.trim() : s.doc!.name } };
        });
        await refreshBrowse(to);
      } catch (e) {
        fail("Rename")(e);
      }
    },
  });
}

function deleteRow() {
  const r = selRow();
  if (!r || r.depth === 0) return;
  const openDoc = getState().doc?.path;
  if (openDoc && (openDoc === r.path || openDoc.startsWith(r.path + "/")))
    return showError("Close this document before deleting it.", "Delete");
  showDialog({
    kind: "confirm",
    title: "Delete",
    message: r.isDir ? `Delete the folder "${r.name}" and everything in it?` : `Delete "${r.name}"?`,
    sel: 1,
    onYes: async () => {
      try {
        await docFiles().remove(asEntry(r));
        renameRecent(r.path, null);
        await refreshBrowse();
      } catch (e) {
        fail("Delete")(e);
      }
    },
    onNo: () => {},
  });
}

function copyRow(cut: boolean) {
  const r = selRow();
  if (!r || r.depth === 0) return;
  if (r.isDir && !cut) return showError("Folders can be moved, but not copied.", "Copy");
  setState((s) => ({ ...s, browse: { ...s.browse, clipboard: { path: r.path, cut } } }));
}

async function paste() {
  const clip = getState().browse.clipboard;
  if (!clip) return;
  const dest = targetFolder();
  const f = docFiles();
  const row = { name: "", path: clip.path, isDir: !clip.path.endsWith(".qdoc"), size: 0, modified: 0 };
  try {
    let to: string;
    if (clip.cut) {
      if (dest === clip.path || dest.startsWith(clip.path + "/")) return showError("Can't move a folder into itself.", "Paste");
      if (parentOf(clip.path) === dest) return;
      to = await f.move(row, dest);
      renameRecent(clip.path, to);
      setState((s) => {
        const p = s.doc?.path;
        if (!p || !(p === clip.path || p.startsWith(clip.path + "/"))) return s;
        return { ...s, doc: { ...s.doc!, path: to + p.slice(clip.path.length) } };
      });
      setState((s) => ({ ...s, browse: { ...s.browse, clipboard: null } }));
    } else {
      const name = clip.path.split("/").pop()!.replace(/\.qdoc$/, "");
      to = await f.copy({ ...row, name }, dest);
    }
    await refreshBrowse(to);
  } catch (e) {
    fail("Paste")(e);
  }
}

function setSort(sort: "name" | "size" | "date") {
  setState((s) => ({ ...s, browse: { ...s.browse, sort } }));
  void refreshBrowse();
}

function browseMenu(): MenuItem[] {
  const r = selRow();
  const isRoot = !r || r.depth === 0;
  const b = getState().browse;
  return [
    { label: "Open", icon: "file", run: openRow, disabled: !r || r.isDir },
    { label: "New Document", run: newDoc },
    { label: "New Folder", run: newFolder },
    { label: "Rename", run: renameRow, disabled: isRoot },
    { label: "Cut", run: () => copyRow(true), disabled: isRoot },
    { label: "Copy", run: () => copyRow(false), disabled: isRoot || !!r?.isDir },
    { label: "Paste", run: () => void paste(), disabled: !b.clipboard },
    { label: "Delete", run: deleteRow, disabled: isRoot },
    {
      label: "Sort By",
      sub: [
        { label: "Name", run: () => setSort("name") },
        { label: "Size", run: () => setSort("size") },
        { label: "Date Modified", run: () => setSort("date") },
      ],
    },
  ];
}

export function browseKey(key: string) {
  const s = getState();
  const b = s.browse;
  const r = selRow();
  const sel = (i: number) => setState((st) => ({ ...st, browse: { ...st.browse, sel: Math.max(0, Math.min(st.browse.rows.length - 1, i)) } }));
  if (key === "esc") return s.doc ? setState((st) => ({ ...st, view: "doc" })) : goHome();
  if (key === "up") return sel(b.sel - 1);
  if (key === "down") return sel(b.sel + 1);
  if (key === "enter" || key === "click") return openRow();
  if (key === "right" && r?.isDir && !r.open) return setExpanded(r.path, true);
  if (key === "left" && r) {
    if (r.isDir && r.open && r.depth > 0) return setExpanded(r.path, false);
    const parent = b.rows.findIndex((x) => x.path === parentOf(r.path));
    if (parent >= 0) return sel(parent);
    return;
  }
  if (key === "del" || key === "clear") return deleteRow();
  if (key === "menu" || key === "context") return openMenu(browseMenu());
}
