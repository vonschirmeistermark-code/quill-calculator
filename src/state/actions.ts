import { APPS, type AppId, type AppState, type Dialog, type MenuItem } from "./model";
import { APP_MODULES } from "../apps/registry";
import { currentPage, getState, setState } from "./store";
import {
  addPageItems,
  canRedoDoc,
  canUndoDoc,
  closeDoc,
  copyPage,
  cutPage,
  deletePage,
  hasPageClipboard,
  insertPage,
  insertProblem,
  newDoc,
  newDocWithApp,
  openSorter,
  pastePage,
  redoDoc,
  saveDoc,
  saveDocAs,
  scratchToDocument,
  showRecent,
  sorterKey,
  switchPage,
  undoDoc,
} from "./documents";
import { browse, browseKey } from "./browse";
import { getScratchVars } from "./vars";
import { captureScreen, changeContrast, hidePointer, hintText, pointerClick, screenOff, wake } from "./extras";

/** Apps with their own undo (e.g. text entry) can claim ctrl+esc; others get document undo. */
function appHandlesUndo(s: AppState): boolean {
  if (s.view !== "doc") return false;
  const page = currentPage(s);
  return !!page && !!(APP_MODULES[page.app] as { handlesUndo?: boolean }).handlesUndo;
}

// ---- menus ---------------------------------------------------------------

export function openMenu(items: MenuItem[]) {
  setState((s) => ({ ...s, menu: [{ items, sel: firstEnabled(items) }] }));
}

const firstEnabled = (items: MenuItem[]) => Math.max(0, items.findIndex((i) => !i.disabled));

export const closeMenu = () => setState((s) => ({ ...s, menu: null }));

/** Shortcut characters shown beside menu items: 1–9, then A, B, C… */
export const menuKey = (i: number) => (i < 9 ? String(i + 1) : String.fromCharCode(65 + i - 9));

function chooseMenuItem(index: number) {
  const s = getState();
  if (!s.menu) return;
  const level = s.menu[s.menu.length - 1];
  const item = level.items[index];
  if (!item || item.disabled) return;
  if (item.sub) {
    const menu = s.menu.slice();
    menu[menu.length - 1] = { ...level, sel: index };
    menu.push({ items: item.sub, sel: firstEnabled(item.sub) });
    setState((st) => ({ ...st, menu }));
    return;
  }
  closeMenu();
  item.run?.();
}

function menuKeyPress(key: string): void {
  const s = getState();
  if (!s.menu) return;
  const level = s.menu[s.menu.length - 1];
  const move = (d: number) => {
    const n = level.items.length;
    let i = level.sel;
    for (let k = 0; k < n; k++) {
      i = (i + d + n) % n;
      if (!level.items[i].disabled) break;
    }
    const menu = s.menu!.slice();
    menu[menu.length - 1] = { ...level, sel: i };
    setState((st) => ({ ...st, menu }));
  };
  if (key === "up") return move(-1);
  if (key === "down") return move(1);
  if (key === "enter" || key === "click" || key === "right") return chooseMenuItem(level.sel);
  if (key === "esc" || key === "left") {
    if (s.menu.length > 1) setState((st) => ({ ...st, menu: st.menu!.slice(0, -1) }));
    else if (key === "esc") closeMenu();
    return;
  }
  if (key === "menu" || key === "doc") return closeMenu();
  const ch = key.startsWith("ins:") ? key.slice(4).toUpperCase() : "";
  if (ch.length === 1) {
    const idx = level.items.findIndex((_, i) => menuKey(i) === ch);
    if (idx >= 0) chooseMenuItem(idx);
  }
}

// ---- dialogs -------------------------------------------------------------

export const showDialog = (d: Dialog) => setState((s) => ({ ...s, dialog: d, menu: null }));
export const closeDialog = () => setState((s) => ({ ...s, dialog: null }));
export const showError = (message: string, title = "Error") => showDialog({ kind: "error", title, message });

const SETTING_FIELDS = 5;
export const DIGIT_CHOICES = [2, 4, 6, 8, 10, 12];

export function openSettings() {
  const s = getState();
  showDialog({ kind: "settings", field: 0, draft: { ...s.settings, keypad: s.keypadVisible } });
}

function cycle<T>(list: T[], v: T, d: number): T {
  const i = list.indexOf(v);
  return list[(i + d + list.length) % list.length];
}

function dialogKeyPress(key: string) {
  const d = getState().dialog!;
  if (d.kind === "error") {
    if (["enter", "esc", "click"].includes(key)) closeDialog();
    return;
  }
  if (d.kind === "confirm") {
    if (key === "left" || key === "right" || key === "tab") showDialog({ ...d, sel: 1 - d.sel });
    else if (key === "enter" || key === "click") {
      closeDialog();
      (d.sel === 0 ? d.onYes : d.onNo)();
    } else if (key === "esc") closeDialog();
    return;
  }
  if (d.kind === "prompt") {
    if (key === "esc") return closeDialog();
    if (key === "enter" || key === "click") {
      const v = d.value.trim();
      if (!v) return;
      closeDialog();
      return d.onOk(v);
    }
    if (key === "del") return showDialog({ ...d, value: d.value.slice(0, -1) });
    if (key.startsWith("ins:")) return showDialog({ ...d, value: (d.value + key.slice(4)).slice(0, 24) });
    return;
  }
  if (d.kind === "form") {
    if (key === "esc") return closeDialog();
    const n = d.fields.length;
    if (key === "enter") {
      closeDialog();
      return d.onOk(d.fields.map((f) => f.value.trim()));
    }
    if (key === "up" || (key === "tab" && getState().mods.shift)) return showDialog({ ...d, field: (d.field + n - 1) % n });
    if (key === "down" || key === "tab") return showDialog({ ...d, field: (d.field + 1) % n });
    const edit = (fn: (v: string) => string) =>
      showDialog({ ...d, fields: d.fields.map((f, i) => (i === d.field ? { ...f, value: fn(f.value) } : f)) });
    if (key === "del") return edit((v) => v.slice(0, -1));
    if (key === "clear") return edit(() => "");
    if (key === "neg") return edit((v) => v + "-");
    if (key === "pi") return edit((v) => v + "π");
    if (key.startsWith("ins:")) return edit((v) => v + key.slice(4));
    return;
  }
  if (d.kind === "settings") {
    const dr = d.draft;
    if (key === "esc") return closeDialog();
    if (key === "enter") {
      const { keypad, ...settings } = dr;
      setState((s) => ({ ...s, settings, keypadVisible: keypad, dialog: null }));
      return;
    }
    if (key === "up" || (key === "tab" && getState().mods.shift)) return showDialog({ ...d, field: (d.field + SETTING_FIELDS - 1) % SETTING_FIELDS });
    if (key === "down" || key === "tab") return showDialog({ ...d, field: (d.field + 1) % SETTING_FIELDS });
    const dir = key === "left" ? -1 : key === "right" || key === "click" ? 1 : 0;
    if (!dir) return;
    const draft = { ...dr };
    if (d.field === 0) draft.digits = cycle(DIGIT_CHOICES, dr.digits, dir);
    if (d.field === 1) draft.angle = dr.angle === "rad" ? "deg" : "rad";
    if (d.field === 2) draft.mode = cycle(["auto", "exact", "approx"] as const as unknown as ("auto" | "exact" | "approx")[], dr.mode, dir);
    if (d.field === 3) draft.cas = !dr.cas;
    if (d.field === 4) draft.keypad = !dr.keypad;
    showDialog({ ...d, draft });
  }
}

// ---- documents (see documents.ts and browse.ts) ----------------------------

export {
  addPageItems,
  closeDoc,
  insertPage,
  insertProblem,
  newDoc,
  saveDoc,
  saveDocAs,
  switchPage,
} from "./documents";
export { browse } from "./browse";

export function goHome() {
  setState((s) => ({ ...s, view: "home", menu: null, homeSel: s.view === "doc" || s.view === "sorter" ? "4" : s.homeSel }));
}

export function openScratch(page: number) {
  setState((s) => ({ ...s, view: "scratch", scratch: { ...s.scratch, current: page }, menu: null }));
}

export function toggleKeypad() {
  setState((s) => ({ ...s, keypadVisible: !s.keypadVisible }));
}

// ---- doc key menu -------------------------------------------------------

function docMenu(): MenuItem[] {
  const s = getState();
  const inDoc = (s.view === "doc" || s.view === "sorter") && !!s.doc;
  const hasPage = inDoc && !!s.doc!.problems[s.cur.p]?.[s.cur.i];
  return [
    {
      label: "File",
      icon: "file",
      sub: [
        { label: "New Document", run: newDoc },
        { label: "Open Document…", run: browse },
        { label: "Close", run: closeDoc, disabled: !s.doc },
        { label: "Save Document", run: () => saveDoc(), disabled: !s.doc },
        { label: "Save As…", run: () => saveDocAs(), disabled: !s.doc },
      ],
    },
    {
      label: "Edit",
      icon: "edit",
      sub: [
        { label: "Undo", run: undoDoc, disabled: !inDoc || !canUndoDoc() },
        { label: "Redo", run: redoDoc, disabled: !inDoc || !canRedoDoc() },
        { label: "Cut Page", run: cutPage, disabled: !hasPage },
        { label: "Copy Page", run: copyPage, disabled: !hasPage },
        { label: "Paste Page", run: pastePage, disabled: !inDoc || !hasPageClipboard() },
        { label: "Delete Page", run: () => deletePage(), disabled: !hasPage },
      ],
    },
    {
      label: "View",
      icon: "view",
      sub: [
        { label: "Page Sorter", run: openSorter, disabled: !inDoc },
        { label: s.keypadVisible ? "Hide Keypad" : "Show Keypad", run: toggleKeypad },
      ],
    },
    {
      label: "Insert",
      icon: "insert",
      disabled: !inDoc && s.view !== "scratch",
      sub: [
        { label: "Problem", run: insertProblem, disabled: !inDoc },
        { label: "Page", run: () => openMenu(addPageItems()), disabled: !inDoc },
        ...APPS.map((a) => ({ label: a.name, icon: a.id, run: () => insertPage(a.id), disabled: !inDoc })),
        ...(s.view === "scratch" ? [{ label: "Save to Document", run: saveScratchToDoc }] : []),
      ],
    },
    { label: "Page Layout", icon: "layout", disabled: true, sub: [] },
    { label: "Settings", icon: "settings", sub: [{ label: "Settings…", run: openSettings }] },
  ];
}

function saveScratchToDoc() {
  const page = currentPage();
  if (page) scratchToDocument(page, getScratchVars());
}

function appMenu(): MenuItem[] | null {
  const page = currentPage();
  if (!page) return null;
  return APP_MODULES[page.app].menu(page);
}

// ---- the key dispatcher -------------------------------------------------

export type KeyId = string;

/** Keys that latch: ctrl and shift act on the next key press. */
export function press(raw: KeyId, mods?: { ctrl?: boolean; shift?: boolean }) {
  let s = getState();
  if (s.off) return wake(); // any key turns the screen back on
  // The touchpad pointer: the centre click clicks under it; other keys put it away.
  if (s.pointer.on) {
    if (raw === "click") return pointerClick();
    if (raw !== "ctrl" && raw !== "shift") hidePointer();
  }
  if (raw === "ctrl") return setState((st) => ({ ...st, mods: { ...st.mods, ctrl: !st.mods.ctrl } }));
  if (raw === "shift") return setState((st) => ({ ...st, mods: { ...st.mods, shift: !st.mods.shift } }));
  const ctrl = mods?.ctrl ?? s.mods.ctrl;
  const shift = mods?.shift ?? s.mods.shift;
  if (s.mods.ctrl || s.mods.shift) setState((st) => ({ ...st, mods: { ...st.mods, ctrl: false, shift: false } }));
  s = getState();

  let key = raw;
  // ctrl second functions (printed in red above the keys)
  if (ctrl) {
    const alt = CTRL_MAP[raw];
    if (alt) key = alt;
    else if (raw === "shift") return setState((st) => ({ ...st, mods: { ...st.mods, caps: !st.mods.caps } }));
  }
  if (key.startsWith("ins:") && key.length === 5 && /[a-z]/.test(key[4]) && (shift || s.mods.caps))
    key = "ins:" + key[4].toUpperCase();

  // device functions that work on every screen
  if (key === "off") return screenOff();
  if (key === "big") return setState((st) => ({ ...st, big: !st.big }));
  if (key === "contrast+") return changeContrast(1);
  if (key === "contrast-") return changeContrast(-1);
  if (key === "capture") return void captureScreen();
  if (key === "hint") {
    const page = s.view === "doc" || s.view === "scratch" ? currentPage(s) : null;
    return showDialog({ kind: "error", title: "Hint", message: hintText(page?.app ?? null) });
  }

  if (s.dialog) return dialogKeyPress(key);
  if (s.menu) return menuKeyPress(key === "context" ? "menu" : key);

  // keys that work everywhere
  if (key === "home") return s.view === "home" ? undefined : goHome();
  if (key === "pad") return s.view === "scratch" ? goHome() : openScratch(0);
  if (key === "save") return s.doc ? saveDoc() : undefined;
  if (key === "doc") return openMenu(docMenu());
  if (key === "+page") return s.view === "doc" ? openMenu(addPageItems()) : newDoc();
  if (key === "pageprev") return switchPage(-1);
  if (key === "pagenext") return switchPage(1);
  if (key === "sorter") return s.view === "doc" ? openSorter() : s.view === "sorter" ? sorterKey("esc") : undefined;
  if (key === "undo" && (s.view === "doc" || s.view === "sorter") && canUndoDoc() && !appHandlesUndo(s)) return undoDoc();
  if (key === "redo" && (s.view === "doc" || s.view === "sorter") && canRedoDoc() && !appHandlesUndo(s)) return redoDoc();
  if (key === "close") return s.view === "doc" || s.view === "sorter" ? closeDoc() : undefined;
  if (key === "open") return browse();
  if (key === "new") return newDoc();

  if (s.view === "home") return homeKey(key);
  if (s.view === "browse") return browseKey(key);
  if (s.view === "sorter") return sorterKey(key);

  if (key === "menu" || key === "context") {
    const m = appMenu();
    if (m) openMenu(m);
    return;
  }
  const page = currentPage(s);
  if (!page) return;
  // relations and symbols palettes for apps that don't have their own
  if ((key === "relations" || key === "symbols") && page.app !== "calculator") {
    const list = key === "relations" ? RELATIONS : SYMBOLS;
    return openMenu(list.map((r) => ({ label: r, run: () => press("ins:" + r) })));
  }
  APP_MODULES[page.app].onKey(key, page);
}

export const RELATIONS = ["≠", "≥", ">", "≤", "<", "="];
export const SYMBOLS = ["∞", "°", "π", "→", "≈", "!", "%", "|", "θ", "√("];

/** A mouse click on a menu row: like moving to it and pressing enter. */
export function clickMenuRow(depth: number, index: number) {
  const s = getState();
  if (!s.menu || !s.menu[depth]) return;
  const menu = s.menu.slice(0, depth + 1);
  menu[depth] = { ...menu[depth], sel: index };
  setState((st) => ({ ...st, menu }));
  chooseMenuItem(index);
}

/** A mouse click on a dialog button: 0 is OK/Yes, 1 is Cancel/No. */
export function clickDialogButton(i: number) {
  const d = getState().dialog;
  if (!d) return;
  if (d.kind === "confirm") {
    showDialog({ ...d, sel: i });
    return press("enter");
  }
  press(i === 0 ? "enter" : "esc");
}

/** A mouse click on a dialog's field. */
export function clickDialogField(i: number) {
  const d = getState().dialog;
  if (d && (d.kind === "form" || d.kind === "settings")) showDialog({ ...d, field: i });
}

/** A mouse click on a Scratchpad tab. */
export function clickScratchTab(i: number) {
  setState((s) => ({ ...s, scratch: { ...s.scratch, current: i }, menu: null }));
}

/** What each key does with ctrl held. */
export const CTRL_MAP: Record<string, KeyId> = {
  esc: "undo",
  pad: "save",
  home: "off",
  doc: "+page",
  menu: "context",
  left: "pageprev",
  right: "pagenext",
  up: "sorter",
  var: "ins:→",
  del: "clear",
  enter: "approx",
  "ins:^": "ins:root(",
  "ins:^2": "ins:√(",
  "ins:e^(": "ins:ln(",
  "ins:10^(": "ins:log(",
  "ins:(": "ins:[",
  "ins:)": "ins:{",
  neg: "ins:ans",
  "ins:=": "relations",
  templates: "ins::=",
  catalog: "symbols",
  "ins:.": "capture",
  trig: "hint",
  "ins:·": "contrast+",
  "ins:/": "contrast-",
};

// ---- Home ------------------------------------------------------------------

export const HOME_LEFT = ["A", "B"];
export const HOME_RIGHT = ["1", "2", "3", "4", "5"];
export const HOME_ICONS = APPS.map((a) => "app:" + a.id);

function homeRun(id: string) {
  const s = getState();
  if (id === "A") return openScratch(0);
  if (id === "B") return openScratch(1);
  if (id === "1") return newDoc();
  if (id === "2") return browse();
  if (id === "3") return void showRecent();
  if (id === "4") return s.doc ? setState((st) => ({ ...st, view: "doc" })) : undefined;
  if (id === "5") return openSettings();
  if (id.startsWith("app:")) {
    const app = id.slice(4) as AppId;
    if (s.doc) return insertPage(app);
    newDocWithApp(app);
  }
}

function homeKey(key: string) {
  const s = getState();
  const sel = s.homeSel;
  const set = (homeSel: string) => setState((st) => ({ ...st, homeSel }));
  const col = HOME_LEFT.includes(sel) ? HOME_LEFT : HOME_RIGHT.includes(sel) ? HOME_RIGHT : HOME_ICONS;
  const i = col.indexOf(sel);
  if (key === "enter" || key === "click") return homeRun(sel);
  if (key.startsWith("ins:")) {
    const c = key.slice(4).toUpperCase();
    if ([...HOME_LEFT, ...HOME_RIGHT].includes(c)) return homeRun(c);
    return;
  }
  if (key === "up") {
    if (col === HOME_ICONS) return set("5");
    return set(col[Math.max(0, i - 1)]);
  }
  if (key === "down") {
    if (col === HOME_ICONS) return;
    if (i === col.length - 1) return set(HOME_ICONS[0]);
    return set(col[i + 1]);
  }
  if (key === "left" || (key === "tab" && s.mods.shift)) {
    if (col === HOME_ICONS) return set(HOME_ICONS[Math.max(0, i - 1)]);
    if (col === HOME_RIGHT) return set(HOME_LEFT[Math.min(i, 1)]);
    return;
  }
  if (key === "right" || key === "tab") {
    if (col === HOME_ICONS) return set(HOME_ICONS[Math.min(HOME_ICONS.length - 1, i + 1)]);
    if (col === HOME_LEFT) return set(HOME_RIGHT[i]);
  }
}
