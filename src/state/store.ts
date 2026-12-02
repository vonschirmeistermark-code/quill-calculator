import { useSyncExternalStore } from "react";
import { DEFAULT_SETTINGS } from "../engine/calc";
import type { AppState, Doc, Page } from "./model";

const LS_DOCS = "quill.docs";
const LS_SCRATCH = "quill.scratch";
const LS_SETTINGS = "quill.settings";

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const saved = load(LS_SETTINGS, { ...DEFAULT_SETTINGS, keypad: true });

let state: AppState = {
  view: "home",
  homeSel: "A",
  // filled in by main.tsx (needs the app registry) if nothing was saved
  scratch: load(LS_SCRATCH, { pages: [] as Page[], current: 0 }),
  doc: null,
  cur: { p: 0, i: 0 },
  browseSel: 0,
  menu: null,
  dialog: null,
  mods: { ctrl: false, shift: false, caps: false },
  settings: { angle: saved.angle, digits: saved.digits, mode: saved.mode, cas: saved.cas },
  keypadVisible: saved.keypad,
  busy: false,
};

const listeners = new Set<() => void>();

export const getState = () => state;

export function setState(fn: (s: AppState) => AppState) {
  const prev = state;
  state = fn(state);
  if (state === prev) return;
  if (state.scratch !== prev.scratch) localStorage.setItem(LS_SCRATCH, JSON.stringify(state.scratch));
  if (state.settings !== prev.settings || state.keypadVisible !== prev.keypadVisible)
    localStorage.setItem(LS_SETTINGS, JSON.stringify({ ...state.settings, keypad: state.keypadVisible }));
  listeners.forEach((l) => l());
}

export function useAppState(): AppState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

// ---- pages ------------------------------------------------------------

/** The page on screen right now (scratchpad or document), or null on Home. */
export function currentPage(s: AppState = state): Page | null {
  if (s.view === "scratch") return s.scratch.pages[s.scratch.current];
  if (s.view === "doc" && s.doc) return s.doc.problems[s.cur.p]?.[s.cur.i] ?? null;
  return null;
}

/** Replace the current page with an updated copy. */
export function updatePage(fn: (p: Page) => Page) {
  setState((s) => {
    if (s.view === "scratch") {
      const pages = s.scratch.pages.slice();
      pages[s.scratch.current] = fn(pages[s.scratch.current]);
      return { ...s, scratch: { ...s.scratch, pages } };
    }
    if (s.view === "doc" && s.doc) {
      const problems = s.doc.problems.map((pr) => pr.slice());
      problems[s.cur.p][s.cur.i] = fn(problems[s.cur.p][s.cur.i]);
      return { ...s, doc: { ...s.doc, problems, dirty: true } };
    }
    return s;
  });
}

/** Update the current page's app state. Apps call this from onKey. */
export function updatePageState<S>(fn: (state: S) => S) {
  updatePage((p) => ({ ...p, state: fn(p.state as S) }));
}

// ---- saved documents --------------------------------------------------

export function savedDocs(): Doc[] {
  return load<Doc[]>(LS_DOCS, []).sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0));
}

export function writeDoc(doc: Doc) {
  const docs = load<Doc[]>(LS_DOCS, []).filter((d) => d.id !== doc.id);
  docs.push({ ...doc, dirty: false, savedAt: Date.now() });
  localStorage.setItem(LS_DOCS, JSON.stringify(docs));
}

export function deleteDoc(id: string) {
  localStorage.setItem(LS_DOCS, JSON.stringify(load<Doc[]>(LS_DOCS, []).filter((d) => d.id !== id)));
}
