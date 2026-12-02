import { giacRaw } from "../../engine/giac";
import { toGiac } from "../../engine/translate";
import { type MenuItem } from "../../state/model";
import { currentPage, updatePageState } from "../../state/store";
import { inProblem } from "../../state/vars";
import { showDialog, showError } from "../../state/actions";
import { type Col, colLetter, type ListsState, MAX_COLS, newCol, VIS_COLS, VIS_ROWS } from "./model";
import { fmt6, linReg, nums, oneVar } from "./stats";

const st = () => currentPage()?.state as ListsState;
const set = (fn: (s: ListsState) => ListsState) => updatePageState<ListsState>(fn);

function withCols(s: ListsState, upTo: number): Col[] {
  const cols = s.cols.slice();
  while (cols.length <= Math.min(upTo, MAX_COLS - 1)) cols.push(newCol());
  return cols;
}

function moveTo(r: number, c: number) {
  set((s) => {
    r = Math.max(-2, r);
    c = Math.max(0, Math.min(MAX_COLS - 1, c));
    let { top, left } = s;
    if (r >= 0 && r < top) top = r;
    if (r >= top + VIS_ROWS) top = r - VIS_ROWS + 1;
    if (c < left) left = c;
    if (c >= left + VIS_COLS) left = c - VIS_COLS + 1;
    return { ...s, r, c, top, left, edit: null, cols: withCols(s, c) };
  });
}

const isPlainNumber = (t: string) => /^-?(\d+\.?\d*|\.\d+)(ᴇ-?\d+)?$/.test(t);

/** Evaluate an expression in the current problem; returns Giac's text. */
async function evalText(expr: string): Promise<string> {
  const out = (await inProblem(() => giacRaw(`evalf(${toGiac(expr)})`))).trim();
  if (out.startsWith("GIAC_ERROR") || out === "undef") throw new Error("Invalid input");
  return out;
}

/** Replace cell references such as A1 or b12 with their values. */
function withCellRefs(expr: string, cols: Col[]): string {
  return expr.replace(/\b([A-Za-z])(\d+)\b/g, (m, l: string, n: string) => {
    const c = l.toUpperCase().charCodeAt(0) - 65;
    const v = cols[c]?.cells[Number(n) - 1];
    return v === undefined || v === "" ? m : `(${v})`;
  });
}

/** Send a named column to the engine as a list variable, so other apps can use it. */
async function syncColumn(col: Col) {
  if (!col.name) return;
  let last = col.cells.length;
  while (last > 0 && col.cells[last - 1] === "") last--;
  const items = col.cells.slice(0, last).map((v) => (v === "" ? "undef" : v.replace(/ᴇ/g, "e")));
  await inProblem(() => giacRaw(`${col.name}:=[${items.join(",")}]`));
}

async function recomputeFormulas(s: ListsState): Promise<ListsState> {
  const cols = s.cols.slice();
  for (let i = 0; i < cols.length; i++) {
    const f = cols[i].formula;
    if (!f) continue;
    const out = await evalText(f.replace(/^=/, ""));
    const list = out.replace(/^(list|seq)?\[|\]$/g, "").split(",").map((v) => v.trim()).filter(Boolean);
    cols[i] = { ...cols[i], cells: list.map((v) => v.replace(/e\+?/, "ᴇ")) };
    await syncColumn(cols[i]);
  }
  return { ...s, cols };
}

async function commit() {
  const s = st();
  if (s.edit === null) return;
  const text = s.edit.trim();
  const cols = withCols(s, s.c);
  const col = { ...cols[s.c], cells: cols[s.c].cells.slice() };
  try {
    if (s.r === -2) {
      if (text && !/^[a-zA-Z][a-zA-Z0-9]*$/.test(text)) throw new Error("Invalid name");
      col.name = text;
    } else if (s.r === -1) {
      col.formula = text ? "=" + text.replace(/^=/, "") : "";
      if (!text) col.cells = [];
    } else {
      let value = text;
      if (text.startsWith("=")) value = await evalText(withCellRefs(text.slice(1), cols));
      else if (text && !isPlainNumber(text)) value = await evalText(text);
      while (col.cells.length < s.r) col.cells.push("");
      col.cells[s.r] = value.replace(/e\+?/, "ᴇ");
      if (col.formula) col.formula = ""; // typing over a formula column replaces it
    }
    cols[s.c] = col;
    let next: ListsState = { ...s, cols, edit: null };
    next = await recomputeFormulas(next);
    await syncColumn(next.cols[s.c]);
    set(() => next);
    if (s.r >= 0) moveTo(s.r + 1, s.c);
  } catch (e) {
    showError(e instanceof Error ? e.message : String(e));
  }
}

function currentText(s: ListsState): string {
  const col = s.cols[s.c];
  if (!col) return "";
  if (s.r === -2) return col.name;
  if (s.r === -1) return col.formula.replace(/^=/, "");
  return col.cells[s.r] ?? "";
}

export function listsKey(key: string) {
  const s = st();
  if (!s) return;
  if (s.edit !== null) {
    if (key === "enter" || key === "click") return void commit();
    if (key === "esc") return set((x) => ({ ...x, edit: null }));
    if (key === "del") return set((x) => ({ ...x, edit: x.edit!.slice(0, -1) }));
    if (key === "clear") return set((x) => ({ ...x, edit: "" }));
    if (key === "neg") return set((x) => ({ ...x, edit: x.edit + "-" }));
    if (key === "pi") return set((x) => ({ ...x, edit: x.edit + "π" }));
    if (key.startsWith("ins:")) return set((x) => ({ ...x, edit: x.edit + key.slice(4) }));
    if (key === "tab" || key === "down" || key === "up") return void commit();
    return;
  }
  switch (key) {
    case "up":
      return moveTo(s.r - 1, s.c);
    case "down":
      return moveTo(s.r + 1, s.c);
    case "left":
      return moveTo(s.r, s.c - 1);
    case "right":
    case "tab":
      return moveTo(s.r, s.c + 1);
    case "enter":
    case "click":
      return set((x) => ({ ...x, edit: currentText(x) }));
    case "del":
    case "clear":
      return set((x) => ({ ...x, edit: "" })), void commit();
    case "neg":
      return set((x) => ({ ...x, edit: "-" }));
  }
  if (key.startsWith("ins:")) set((x) => ({ ...x, edit: key.slice(4) }));
}

// ---- menu actions ---------------------------------------------------------

function freeColumnsFrom(s: ListsState, from: number, count: number): number {
  for (let c = from; c < MAX_COLS - count; c++) {
    const free = Array.from({ length: count }, (_, k) => s.cols[c + k]).every(
      (col) => !col || (!col.name && !col.formula && col.cells.every((v) => v === "")),
    );
    if (free) return c;
  }
  return MAX_COLS - count;
}

/** Write a results table (titles, values) into two free columns, as the handheld does. */
function writeResults(title: string, rows: [string, number][]) {
  set((s) => {
    const c = freeColumnsFrom(s, s.c + 1, 2);
    const cols = withCols(s, c + 1);
    cols[c] = { name: "", formula: "", cells: [title, ...rows.map(([k]) => k)] };
    cols[c + 1] = { name: "", formula: "", cells: ["", ...rows.map(([, v]) => fmt6(v))] };
    return { ...s, cols };
  });
}

function columnNumbers(c: number): number[] {
  return nums(st().cols[c]?.cells ?? []);
}

function oneVarStats() {
  const s = st();
  try {
    const res = oneVar(columnNumbers(s.c));
    writeResults("One-Var " + (s.cols[s.c].name || colLetter(s.c)), Object.entries(res));
  } catch (e) {
    showError(e instanceof Error ? e.message : String(e));
  }
}

function linRegStats() {
  const s = st();
  const named = s.cols.map((c, i) => ({ c, i })).filter((x) => x.c.name);
  const guessX = s.cols[s.c]?.name || colLetter(s.c);
  const guessY = s.cols[s.c + 1]?.name || colLetter(s.c + 1);
  showDialog({
    kind: "form",
    title: "Linear Regression (mx+b)",
    field: 0,
    fields: [
      { label: "X List:", value: guessX },
      { label: "Y List:", value: guessY },
    ],
    onOk: ([xn, yn]) => {
      const find = (n: string) => {
        const byName = named.find((x) => x.c.name === n);
        if (byName) return byName.i;
        if (/^[A-Za-z]$/.test(n)) return n.toUpperCase().charCodeAt(0) - 65;
        return -1;
      };
      const xi = find(xn);
      const yi = find(yn);
      if (xi < 0 || yi < 0) return showError("List not found");
      try {
        const r = linReg(columnNumbers(xi), columnNumbers(yi));
        writeResults("Linear Regression (mx+b)", [
          ["m", r.m],
          ["b", r.b],
          ["r²", r.r2],
          ["r", r.r],
          ["n", r.n],
        ]);
      } catch (e) {
        showError(e instanceof Error ? e.message : String(e));
      }
    },
  });
}

function generateSequence() {
  showDialog({
    kind: "form",
    title: "Sequence",
    field: 0,
    fields: [
      { label: "Formula: u(n)=", value: "n" },
      { label: "Initial n:", value: "1" },
      { label: "Final n:", value: "10" },
    ],
    onOk: ([f, a, b]) => {
      set((s) => {
        const cols = withCols(s, s.c);
        cols[s.c] = { ...cols[s.c], formula: `=seq(${f},n,${a},${b})` };
        return { ...s, cols };
      });
      void recomputeFormulas(st()).then((n) => set(() => n), (e) => showError(String(e.message ?? e)));
    },
  });
}

function sortColumn(desc: boolean) {
  set((s) => {
    const cols = s.cols.slice();
    const col = cols[s.c];
    const sorted = nums(col.cells).sort((a, b) => (desc ? b - a : a - b));
    cols[s.c] = { ...col, formula: "", cells: sorted.map(fmt6) };
    void syncColumn(cols[s.c]);
    return { ...s, cols };
  });
}

function deleteColumn() {
  set((s) => {
    const cols = s.cols.slice();
    cols.splice(s.c, 1);
    cols.push(newCol());
    return { ...s, cols };
  });
}

function insertRow(del: boolean) {
  set((s) => {
    if (s.r < 0) return s;
    const cols = s.cols.map((c) => {
      if (c.formula) return c;
      const cells = c.cells.slice();
      if (del) cells.splice(s.r, 1);
      else if (cells.length > s.r) cells.splice(s.r, 0, "");
      return { ...c, cells };
    });
    return { ...s, cols };
  });
}

const later: MenuItem[] = [{ label: "Coming in a later phase", disabled: true }];

export function listsMenu(): MenuItem[] {
  return [
    {
      label: "Actions",
      icon: "actions",
      sub: [
        { label: "Delete Column", run: deleteColumn },
        { label: "Delete Row", run: () => insertRow(true) },
        { label: "Go To…", disabled: true },
      ],
    },
    {
      label: "Insert",
      icon: "insert",
      sub: [{ label: "Insert Row", run: () => insertRow(false) }],
    },
    {
      label: "Data",
      icon: "table",
      sub: [
        { label: "Generate Sequence…", run: generateSequence },
        { label: "Data Capture", disabled: true },
        { label: "Fill", disabled: true },
        { label: "Sort Ascending", run: () => sortColumn(false) },
        { label: "Sort Descending", run: () => sortColumn(true) },
      ],
    },
    {
      label: "Statistics",
      icon: "statistics",
      sub: [
        {
          label: "Stat Calculations",
          sub: [
            { label: "One-Variable Statistics…", run: oneVarStats },
            { label: "Linear Regression (mx+b)…", run: linRegStats },
          ],
        },
        { label: "Distributions", sub: later },
        { label: "Confidence Intervals", sub: later },
        { label: "Stat Tests", sub: later },
      ],
    },
    { label: "Table", icon: "table", sub: later },
  ];
}
