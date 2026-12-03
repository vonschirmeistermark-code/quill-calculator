import type { CalcSettings } from "../engine/calc";

export type AppId = "calculator" | "graphs" | "geometry" | "lists" | "data" | "notes" | "python";

export const APPS: { id: AppId; name: string; short: string }[] = [
  { id: "calculator", name: "Calculator", short: "Calculator" },
  { id: "graphs", name: "Graphs", short: "Graphs" },
  { id: "geometry", name: "Geometry", short: "Geometry" },
  { id: "lists", name: "Lists & Spreadsheet", short: "Lists & Spreadsheet" },
  { id: "data", name: "Data & Statistics", short: "Data & Statistics" },
  { id: "notes", name: "Notes", short: "Notes" },
  { id: "python", name: "Python", short: "Python" },
];

export type HistoryItem = {
  id: string;
  input: string; // what the user typed
  inputLatex: string;
  outputLatex?: string;
  text?: string; // plain result, pasted back when selected
  error?: string;
};

export type CalcState = {
  history: HistoryItem[];
  entry: string;
  cursor: number;
  /** Selected row when browsing history with ▲▼: 2*i = input, 2*i+1 = answer. */
  sel: number | null;
};

/** One page of a document. `state` belongs to the page's app (plain JSON). */
export type Page<S = unknown> = { id: string; app: AppId; state: S };

export type Doc = {
  id: string;
  name: string | null; // null until first saved
  problems: Page[][];
  dirty: boolean;
  savedAt?: number;
  /** Where the document is saved (a .qdoc file), once it has been saved. */
  path?: string;
  /**
   * Variables of each problem, parallel to `problems`: name -> Giac definition
   * text ("3/4", "(x)->x^2+1"). Pages in the same problem share them.
   */
  problemVars?: Record<string, string>[];
};

/** One row of the My Documents tree. */
export type BrowseRow = {
  path: string;
  name: string;
  isDir: boolean;
  size: number;
  modified: number;
  depth: number;
  open?: boolean; // folders: expanded
};

export type BrowseState = {
  rows: BrowseRow[];
  sel: number;
  expanded: string[]; // folder paths that are open
  sort: "name" | "size" | "date";
  clipboard: { path: string; cut: boolean } | null;
  loading: boolean;
};

export type MenuItem = {
  label: string;
  icon?: string;
  sub?: MenuItem[];
  run?: () => void;
  disabled?: boolean;
};

export type MenuLevel = { items: MenuItem[]; sel: number };

export type Dialog =
  | { kind: "error"; title: string; message: string }
  | { kind: "prompt"; title: string; label: string; value: string; onOk: (v: string) => void }
  | { kind: "form"; title: string; fields: { label: string; value: string }[]; field: number; onOk: (values: string[]) => void }
  | { kind: "settings"; field: number; draft: CalcSettings & { keypad: boolean } }
  | { kind: "confirm"; title: string; message: string; sel: number; onYes: () => void; onNo: () => void };

export type View = "home" | "doc" | "scratch" | "browse" | "sorter";

export type AppState = {
  view: View;
  homeSel: string; // id of the focused home item
  scratch: { pages: Page[]; current: number };
  doc: Doc | null;
  cur: { p: number; i: number }; // problem index, page index
  browse: BrowseState;
  /** Page sorter selection: index into the flat page list. */
  sorterSel: number;
  /** Page sorter: page id being moved (grabbed), if any. */
  sorterGrab: string | null;
  menu: MenuLevel[] | null;
  dialog: Dialog | null;
  mods: { ctrl: boolean; shift: boolean; caps: boolean };
  settings: CalcSettings;
  keypadVisible: boolean;
  busy: boolean;
  /** ctrl+home: screen off until any key. */
  off: boolean;
  /** Screen contrast step, −4…4 (ctrl × / ctrl ÷). */
  contrast: number;
  /** Bigger screen layout, chosen with the button beside the device. */
  big: boolean;
  /** Touchpad pointer, in screen pixels. */
  pointer: { x: number; y: number; on: boolean };
  /** Short message shown at the bottom of the screen. */
  toast: string | null;
};

let n = 0;
export const uid = () => Date.now().toString(36) + (n++).toString(36);

export const newCalc = (): CalcState => ({ history: [], entry: "", cursor: 0, sel: null });

