// Documents: new / open / save / save as / close, problems and pages,
// page sorter, undo of page changes, and recent documents.
import { APPS, type AppId, type Doc, type MenuItem, type Page, uid } from "./model";
import { newPage } from "../apps/registry";
import { getState, setState } from "./store";
import { openMenu, showDialog, showError } from "./actions";
import { DocumentFiles, ExistsError, parentOf, type FileBackend } from "../documents/files";
import { LocalStorageBackend } from "../documents/localBackend";
import { TauriBackend, isTauri } from "../documents/tauriBackend";
import { nameFromPath, validateFileName } from "../documents/format";
import { resetScope } from "../engine/scope";

export const MAX_PROBLEMS = 30;
export const MAX_PAGES = 50;

// ---- file access -----------------------------------------------------------

let files: DocumentFiles | null = null;
export function docFiles(): DocumentFiles {
  if (!files) {
    const backend: FileBackend = isTauri() ? new TauriBackend() : new LocalStorageBackend();
    files = new DocumentFiles(backend);
  }
  return files;
}
/** Tests swap in a MemoryBackend. */
export function setDocFiles(f: DocumentFiles) {
  files = f;
}

// ---- recent documents --------------------------------------------------------

const LS_RECENT = "quill.recent";
export function recentPaths(): string[] {
  try {
    return JSON.parse(localStorage.getItem(LS_RECENT) ?? "[]");
  } catch {
    return [];
  }
}
function addRecent(path: string) {
  const list = [path, ...recentPaths().filter((p) => p !== path)].slice(0, 10);
  localStorage.setItem(LS_RECENT, JSON.stringify(list));
}
function renameRecent(from: string, to: string | null) {
  const list = recentPaths()
    .map((p) => (p === from ? to : p.startsWith(from + "/") && to ? to + p.slice(from.length) : p))
    .filter((p): p is string => !!p && !(to === null && p.startsWith(from + "/")));
  localStorage.setItem(LS_RECENT, JSON.stringify(list));
}
export { renameRecent };

/** Home ▸ 3 Recent…: a menu of recently used documents. */
export async function showRecent() {
  const f = docFiles();
  const paths = recentPaths();
  const exists = await Promise.all(paths.map((p) => f.backend.exists(p).catch(() => false)));
  const live = paths.filter((_, i) => exists[i]);
  if (!live.length) return showError("No recent documents.", "Recent");
  openMenu(live.map((p) => ({ label: nameFromPath(p), icon: "file", run: () => openDocPath(p) })));
}

// ---- helpers -----------------------------------------------------------------

/** Copy of the doc's problemVars that is always the same length as problems. */
function varsOf(doc: Doc): Record<string, string>[] {
  return doc.problems.map((_, i) => doc.problemVars?.[i] ?? {});
}

function emptyDoc(firstApp?: AppId): Doc {
  return { id: uid(), name: null, problems: [firstApp ? [newPage(firstApp)] : []], problemVars: [{}], dirty: firstApp != null };
}

const isEmptyDoc = (d: Doc) => d.problems.every((p) => p.length === 0);

/** Ask "save changes?" before replacing or closing a document with unsaved changes. */
export function withSaveCheck(then: () => void) {
  const s = getState();
  if (!s.doc || !s.doc.dirty || isEmptyDoc(s.doc)) return then();
  showDialog({
    kind: "confirm",
    title: "Save Document",
    message: `Do you want to save changes to ${s.doc.name ?? "this document"}?`,
    sel: 0,
    onYes: () => saveDoc(then),
    onNo: then,
  });
}

function setDoc(doc: Doc | null, extra: Partial<ReturnType<typeof getState>> = {}) {
  undoStack = [];
  redoStack = [];
  resetScope();
  setState((s) => ({ ...s, doc, cur: { p: 0, i: 0 }, sorterSel: 0, sorterGrab: null, ...extra }));
}

// ---- new / open / save / close -------------------------------------------------

export function newDoc() {
  withSaveCheck(() => {
    setDoc(emptyDoc(), { view: "doc" });
    openMenu(addPageItems(true));
  });
}

/** Home app icons: start a new document with this app (or add it to the current one). */
export function newDocWithApp(app: AppId) {
  setDoc(emptyDoc(app), { view: "doc" });
}

export async function openDocPath(path: string) {
  let doc: Doc;
  try {
    doc = await docFiles().open(path);
  } catch (e) {
    return showError(e instanceof Error ? e.message : String(e), "Open Document");
  }
  withSaveCheck(() => {
    addRecent(path);
    setDoc(doc, { view: "doc" });
  });
}

export function saveDoc(then?: () => void) {
  const s = getState();
  if (!s.doc) return;
  if (!s.doc.path) return saveDocAs(then);
  const doc = s.doc;
  docFiles()
    .save(doc, doc.path!)
    .then(() => {
      setState((st) => (st.doc?.id === doc.id ? { ...st, doc: { ...st.doc, dirty: false, savedAt: Date.now() } } : st));
      addRecent(doc.path!);
      then?.();
    })
    .catch((e) => showError(`Could not save: ${e instanceof Error ? e.message : e}`, "Save Document"));
}

export function saveDocAs(then?: () => void) {
  const s = getState();
  if (!s.doc) return;
  const doc = s.doc;
  showDialog({
    kind: "prompt",
    title: "Save As",
    label: "File Name:",
    value: doc.name ?? "",
    onOk: async (name) => {
      const bad = validateFileName(name);
      if (bad) return showError(bad, "Save As");
      const f = docFiles();
      const folder = doc.path ? parentOf(doc.path) : await f.backend.root();
      const write = async (overwrite: boolean) => {
        const current = getState().doc ?? doc;
        const path = await f.saveAs(current, folder, name, overwrite);
        setState((st) =>
          st.doc?.id === current.id ? { ...st, doc: { ...st.doc, name: name.trim(), path, dirty: false, savedAt: Date.now() } } : st,
        );
        addRecent(path);
        then?.();
      };
      try {
        await write(false);
      } catch (e) {
        if (e instanceof ExistsError) {
          showDialog({
            kind: "confirm",
            title: "Save As",
            message: `"${name}" already exists. Replace it?`,
            sel: 1,
            onYes: () => write(true).catch((err) => showError(String(err), "Save As")),
            onNo: () => {},
          });
        } else showError(e instanceof Error ? e.message : String(e), "Save As");
      }
    },
  });
}

export function closeDoc() {
  withSaveCheck(() => {
    setDoc(null);
    setState((s) => ({ ...s, view: "home", homeSel: "1" }));
  });
}

// ---- pages and problems ----------------------------------------------------------

type Snapshot = { problems: Page[][]; problemVars: Record<string, string>[]; cur: { p: number; i: number } };
let undoStack: Snapshot[] = [];
let redoStack: Snapshot[] = [];

function snapshot(): Snapshot | null {
  const s = getState();
  return s.doc ? { problems: s.doc.problems, problemVars: varsOf(s.doc), cur: s.cur } : null;
}

/** Change the page structure of the open document (undoable). */
function changeDoc(fn: (problems: Page[][], vars: Record<string, string>[], cur: { p: number; i: number }) => { p: number; i: number } | void) {
  const s = getState();
  if (!s.doc) return;
  const before = snapshot()!;
  const problems = s.doc.problems.map((p) => p.slice());
  const vars = varsOf(s.doc);
  const cur = fn(problems, vars, { ...s.cur }) ?? s.cur;
  undoStack.push(before);
  if (undoStack.length > 50) undoStack.shift();
  redoStack = [];
  if (problems.length !== s.doc.problems.length) resetScope();
  setState((st) => ({ ...st, doc: st.doc && { ...st.doc, problems, problemVars: vars, dirty: true }, cur }));
}

/** Restore page structure, keeping the latest contents of pages that still exist. */
function restore(snap: Snapshot) {
  const s = getState();
  if (!s.doc) return;
  const latest = new Map(s.doc.problems.flat().map((p) => [p.id, p]));
  const problems = snap.problems.map((pr) => pr.map((p) => latest.get(p.id) ?? p));
  resetScope();
  setState((st) => ({ ...st, doc: st.doc && { ...st.doc, problems, problemVars: snap.problemVars, dirty: true }, cur: snap.cur }));
}

export const canUndoDoc = () => undoStack.length > 0;
export const canRedoDoc = () => redoStack.length > 0;
export function undoDoc() {
  const snap = undoStack.pop();
  if (!snap) return;
  redoStack.push(snapshot()!);
  restore(snap);
}
export function redoDoc() {
  const snap = redoStack.pop();
  if (!snap) return;
  undoStack.push(snapshot()!);
  restore(snap);
}

export function addPageItems(firstPage = false): MenuItem[] {
  return APPS.map((a) => ({ label: `Add ${a.name}`, icon: a.id, run: () => insertPage(a.id, firstPage) }));
}

/** Insert a page after the current one, in the same problem (ctrl+I / doc ▸ Insert ▸ Page). */
export function insertPage(app: AppId, _replaceEmpty = false) {
  const s = getState();
  if (!s.doc) return newDocWithApp(app);
  if (s.doc.problems[s.cur.p].length >= MAX_PAGES) return showError(`A problem can have at most ${MAX_PAGES} pages.`);
  changeDoc((problems, _v, cur) => {
    const prob = problems[cur.p];
    const i = prob.length ? cur.i + 1 : 0;
    prob.splice(i, 0, newPage(app));
    return { p: cur.p, i };
  });
  setState((st) => ({ ...st, view: "doc" }));
}

/** doc ▸ Insert ▸ Problem: a new problem after the current one, with its own variables. */
export function insertProblem() {
  const s = getState();
  if (!s.doc) return;
  if (s.doc.problems.length >= MAX_PROBLEMS) return showError(`A document can have at most ${MAX_PROBLEMS} problems.`);
  changeDoc((problems, vars, cur) => {
    problems.splice(cur.p + 1, 0, []);
    vars.splice(cur.p + 1, 0, {});
    return { p: cur.p + 1, i: 0 };
  });
  setState((st) => ({ ...st, view: "doc" }));
  openMenu(addPageItems(true));
}

/** Delete a page. A problem left with no pages is removed, unless it is the only one. */
export function deletePage(p = getState().cur.p, i = getState().cur.i) {
  const s = getState();
  if (!s.doc?.problems[p]?.[i]) return;
  changeDoc((problems, vars) => {
    problems[p].splice(i, 1);
    if (problems[p].length === 0 && problems.length > 1) {
      problems.splice(p, 1);
      vars.splice(p, 1);
      const np = Math.min(p, problems.length - 1);
      return { p: np, i: p > np ? problems[np].length - 1 : 0 };
    }
    return { p, i: Math.max(0, Math.min(i, problems[p].length - 1)) };
  });
  if (getState().doc!.problems.every((pr) => pr.length === 0)) openMenu(addPageItems(true));
}

/** Move a page to a new spot (page sorter). Moving to another problem changes which variables it sees. */
export function movePage(from: { p: number; i: number }, to: { p: number; i: number }) {
  const s = getState();
  if (!s.doc) return;
  const page = s.doc.problems[from.p]?.[from.i];
  if (!page) return;
  if (from.p !== to.p && s.doc.problems[to.p]?.length >= MAX_PAGES) return showError(`A problem can have at most ${MAX_PAGES} pages.`);
  changeDoc((problems, vars) => {
    problems[from.p].splice(from.i, 1);
    problems[to.p].splice(Math.max(0, Math.min(to.i, problems[to.p].length)), 0, page);
    if (problems[from.p].length === 0 && problems.length > 1) {
      problems.splice(from.p, 1);
      vars.splice(from.p, 1);
    }
    const p = problems.findIndex((pr) => pr.includes(page));
    return { p, i: problems[p].indexOf(page) };
  });
}

let pageClipboard: Page | null = null;
export const hasPageClipboard = () => pageClipboard !== null;
export function copyPage() {
  const s = getState();
  const page = s.doc?.problems[s.cur.p]?.[s.cur.i];
  if (page) pageClipboard = structuredClone(page);
}
export function cutPage() {
  copyPage();
  deletePage();
}
export function pastePage() {
  const s = getState();
  if (!pageClipboard || !s.doc) return;
  if (s.doc.problems[s.cur.p].length >= MAX_PAGES) return showError(`A problem can have at most ${MAX_PAGES} pages.`);
  const page = { ...structuredClone(pageClipboard), id: uid() };
  changeDoc((problems, _v, cur) => {
    const i = problems[cur.p].length ? cur.i + 1 : 0;
    problems[cur.p].splice(i, 0, page);
    return { p: cur.p, i };
  });
}

/** Put the Scratchpad page into the open document (or a new one). */
export function scratchToDocument(page: Page, vars: Record<string, string>) {
  const s = getState();
  const copy = { ...structuredClone(page), id: uid() };
  if (!s.doc) {
    setDoc({ id: uid(), name: null, problems: [[copy]], problemVars: [vars], dirty: true }, { view: "doc" });
    return;
  }
  changeDoc((problems, v) => {
    problems.push([copy]);
    v.push(vars);
    return { p: problems.length - 1, i: 0 };
  });
  setState((st) => ({ ...st, view: "doc" }));
}

export function switchPage(d: number) {
  setState((s) => {
    if (s.view === "scratch") {
      const n = s.scratch.pages.length;
      return { ...s, scratch: { ...s.scratch, current: (s.scratch.current + d + n) % n } };
    }
    if ((s.view !== "doc" && s.view !== "sorter") || !s.doc) return s;
    const flat = flatPages(s.doc);
    if (s.view === "sorter") {
      const sorterSel = Math.max(0, Math.min(flat.length - 1, s.sorterSel + d));
      return { ...s, sorterSel };
    }
    const at = flat.findIndex((x) => x.p === s.cur.p && x.i === s.cur.i);
    const next = flat[at + d];
    return next ? { ...s, cur: { p: next.p, i: next.i } } : s;
  });
}

export function flatPages(doc: Doc) {
  return doc.problems.flatMap((pr, p) => pr.map((page, i) => ({ p, i, page })));
}

// ---- page sorter (ctrl+▲, doc ▸ View ▸ Page Sorter) ------------------------------

export function openSorter() {
  const s = getState();
  if (!s.doc) return;
  const flat = flatPages(s.doc);
  const at = Math.max(0, flat.findIndex((x) => x.p === s.cur.p && x.i === s.cur.i));
  setState((st) => ({ ...st, view: "sorter", sorterSel: at, sorterGrab: null, menu: null }));
}

function sorterGoTo() {
  const s = getState();
  const t = flatPages(s.doc!)[s.sorterSel];
  setState((st) => ({ ...st, view: "doc", sorterGrab: null, cur: t ? { p: t.p, i: t.i } : st.cur }));
}

function sorterSelectCur() {
  const s = getState();
  const t = flatPages(s.doc!)[s.sorterSel];
  if (t) setState((st) => ({ ...st, cur: { p: t.p, i: t.i } }));
}

/** Where the selection goes in sorter: across problems with ▲▼, along with ◀▶. */
function sorterMove(key: string) {
  const s = getState();
  const flat = flatPages(s.doc!);
  const cur = flat[s.sorterSel];
  if (!cur) return;
  let target = s.sorterSel;
  if (key === "left") target = s.sorterSel - 1;
  if (key === "right") target = s.sorterSel + 1;
  if (key === "up" || key === "down") {
    const np = cur.p + (key === "up" ? -1 : 1);
    const idx = flat.findIndex((x) => x.p === np && x.i === Math.min(cur.i, (s.doc!.problems[np]?.length ?? 1) - 1));
    if (idx >= 0) target = idx;
  }
  target = Math.max(0, Math.min(flat.length - 1, target));
  if (s.sorterGrab) {
    // carry the grabbed page along
    const from = { p: cur.p, i: cur.i };
    let to: { p: number; i: number };
    if (key === "left" || key === "right") {
      const d = key === "left" ? -1 : 1;
      const len = s.doc!.problems[cur.p].length;
      if (cur.i + d >= 0 && cur.i + d < len) to = { p: cur.p, i: cur.i + d };
      else {
        // step into the neighbouring problem
        const np = cur.p + d;
        if (np < 0 || np >= s.doc!.problems.length) return;
        to = { p: np, i: d < 0 ? s.doc!.problems[np].length : 0 };
      }
    } else {
      const np = cur.p + (key === "up" ? -1 : 1);
      if (np < 0 || np >= s.doc!.problems.length) return;
      to = { p: np, i: Math.min(cur.i, s.doc!.problems[np].length) };
    }
    movePage(from, to);
    const doc = getState().doc!;
    const at = flatPages(doc).findIndex((x) => x.page.id === s.sorterGrab);
    setState((st) => ({ ...st, sorterSel: Math.max(0, at) }));
    return;
  }
  setState((st) => ({ ...st, sorterSel: target }));
}

export function sorterKey(key: string) {
  const s = getState();
  if (!s.doc) return;
  if (key === "esc") {
    if (s.sorterGrab) return setState((st) => ({ ...st, sorterGrab: null }));
    return sorterGoTo();
  }
  if (["up", "down", "left", "right"].includes(key)) return sorterMove(key);
  if (key === "enter") {
    if (s.sorterGrab) return setState((st) => ({ ...st, sorterGrab: null }));
    return sorterGoTo();
  }
  if (key === "click" || key === "grab") {
    const t = flatPages(s.doc)[s.sorterSel];
    return setState((st) => ({ ...st, sorterGrab: st.sorterGrab ? null : t?.page.id ?? null }));
  }
  if (key === "del" || key === "clear") {
    sorterSelectCur();
    return confirmDeletePage();
  }
  if (key === "menu" || key === "context") {
    sorterSelectCur();
    openMenu(sorterMenu());
  }
}

function confirmDeletePage() {
  const s = getState();
  if (!s.doc) return;
  deletePage();
  const doc = getState().doc!;
  const flat = flatPages(doc);
  const at = flat.findIndex((x) => x.p === getState().cur.p && x.i === getState().cur.i);
  setState((st) => ({ ...st, sorterSel: Math.max(0, at) }));
  if (flat.length === 0) setState((st) => ({ ...st, view: "doc" }));
}

function sorterMenu(): MenuItem[] {
  const resync = () => {
    const st = getState();
    const at = flatPages(st.doc!).findIndex((x) => x.p === st.cur.p && x.i === st.cur.i);
    setState((x) => ({ ...x, sorterSel: Math.max(0, at) }));
  };
  return [
    { label: "Go to Page", run: sorterGoTo },
    { label: "Move Page", run: () => sorterKey("grab") },
    { label: "Cut", run: () => (cutPage(), resync()) },
    { label: "Copy", run: copyPage },
    { label: "Paste", run: () => (pastePage(), resync()), disabled: !hasPageClipboard() },
    { label: "Delete Page", run: confirmDeletePage },
    { label: "Insert Problem", run: () => insertProblem() },
  ];
}

// ---- moving the Calculator/apps away from old saved docs -------------------------

/** One-time move of documents saved by the first version (kept in localStorage) into My Documents. */
export async function migrateOldDocs() {
  const KEY = "quill.docs";
  const raw = localStorage.getItem(KEY);
  if (!raw) return;
  try {
    const old = JSON.parse(raw) as Doc[];
    const f = docFiles();
    const root = await f.backend.root();
    for (const d of old) {
      const name = (d.name ?? "Document").replace(/[/\\:*?"<>|]/g, "-");
      try {
        await f.saveAs({ ...d, problemVars: varsOf(d) }, root, name);
      } catch {
        /* name taken: skip */
      }
    }
    localStorage.removeItem(KEY);
  } catch {
    /* unreadable: leave it */
  }
}

