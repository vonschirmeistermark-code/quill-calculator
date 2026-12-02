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

export type View = "home" | "doc" | "scratch" | "browse";

export type AppState = {
  view: View;
  homeSel: string; // id of the focused home item
  scratch: { pages: Page[]; current: number };
  doc: Doc | null;
  cur: { p: number; i: number }; // problem index, page index
  browseSel: number;
  menu: MenuLevel[] | null;
  dialog: Dialog | null;
  mods: { ctrl: boolean; shift: boolean; caps: boolean };
  settings: CalcSettings;
  keypadVisible: boolean;
  busy: boolean;
};

let n = 0;
export const uid = () => Date.now().toString(36) + (n++).toString(36);

export const newCalc = (): CalcState => ({ history: [], entry: "", cursor: 0, sel: null });

