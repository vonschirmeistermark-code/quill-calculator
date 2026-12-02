// What the keys, mouse and menus do on a Graphs page.

import type { MenuItem } from "../../state/model";
import { currentPage, getState, updatePageState } from "../../state/store";
import { showError } from "../../state/actions";
import { ExprError } from "./expr";
import type { Digits } from "./format";
import {
  type AnalysisKind,
  analysable,
  buildFn,
  COLOR_NAMES,
  COLORS,
  type Compiled,
  colorFor,
  compileAll,
  computePlaced,
  defaultFields,
  evalNumber,
  fieldLabels,
  fieldsOf,
  type FnKind,
  fnId,
  type GraphFn,
  type GraphsState,
  type Placed,
  nearbyPOI,
  newGraphs,
  nextFreeN,
  STANDARD_WIN,
  type Tool,
  type Win,
  zoomAbout,
  zoomFit,
  zoomSquare,
  zoomZero,
} from "./model";

// ---------- access ----------

export const degrees = () => getState().settings.angle === "deg";

function gs(): GraphsState | null {
  const p = currentPage();
  return p?.app === "graphs" ? withDefaults(p.state as GraphsState) : null;
}

/** Pages saved by an older version may lack newer fields. */
export function withDefaults(s: GraphsState): GraphsState {
  if (s && s.entry && s.settings) return s;
  return { ...newGraphs(), ...(s ?? {}) };
}

function set(fn: (s: GraphsState) => GraphsState) {
  if (gs()) updatePageState<GraphsState>((s) => fn(withDefaults(s)));
}

const cache = new WeakMap<GraphFn[], { deg: boolean; c: Compiled }>();
export function compiled(s: GraphsState): Compiled {
  const deg = degrees();
  const hit = cache.get(s.fns);
  if (hit && hit.deg === deg) return hit.c;
  const c = compileAll(s.fns, deg);
  cache.set(s.fns, { deg, c });
  return c;
}

/** Plot size in CSS px, reported by the view so keys can move in pixel-sized steps. */
export const plotSize = { W: 400, H: 276 };

const uidp = () => Math.random().toString(36).slice(2, 9);

// ---------- entry line ----------

function openEntry(s: GraphsState, at: number, kind?: FnKind): GraphsState {
  const f = s.fns[at];
  if (f) return { ...s, tool: null, entry: { open: true, at, field: 0, text: fieldsOf(f), cursor: fieldsOf(f)[0].length, kind: f.kind, n: f.n } };
  const k = kind ?? s.entry.kind ?? "f";
  return { ...s, tool: null, entry: { open: true, at: s.fns.length, field: 0, text: defaultFields(k), cursor: 0, kind: k, n: nextFreeN(s.fns, k) } };
}

export function newEntry(kind: FnKind) {
  set((s) => openEntry({ ...s, dialog: null }, s.fns.length, kind));
}

function insertText(s: GraphsState, text: string): GraphsState {
  const e = s.entry;
  const cur = e.text[e.field];
  const t = e.text.slice();
  t[e.field] = cur.slice(0, e.cursor) + text + cur.slice(e.cursor);
  return { ...s, entry: { ...e, text: t, cursor: e.cursor + text.length } };
}

const KEY_TEXT: Record<string, string> = {
  pi: "π",
  neg: "-",
  trig: "sin(",
  punct: ",",
};

function commitEntry(s: GraphsState): GraphsState | null {
  const e = s.entry;
  if (e.text.every((t) => !t.trim()) || (e.kind !== "f" && !e.text[0].trim())) {
    // empty line: deleting an existing function's expression removes it
    if (s.fns[e.at]) return dropFn(s, e.at);
    return { ...s, entry: { ...e, open: false } };
  }
  const old = s.fns[e.at];
  const others = s.fns.filter((_, i) => i !== e.at);
  try {
    const color = old?.color ?? colorFor(s.fns);
    const fn = buildFn(e.kind, e.n, e.text, color, degrees(), others);
    if (old?.hidden) fn.hidden = true;
    const fns = s.fns.slice();
    if (old) fns[e.at] = fn;
    else fns.push(fn);
    const next = { ...s, fns };
    // ready for the next function, like the handheld (f2(x)= after f1)
    const n = nextFreeN(fns, e.kind);
    return { ...next, entry: { open: false, at: fns.length, field: 0, text: defaultFields(e.kind), cursor: 0, kind: e.kind, n } };
  } catch (err) {
    showError(err instanceof ExprError ? err.message : String(err), "Syntax Error");
    return null;
  }
}

function dropFn(s: GraphsState, at: number): GraphsState {
  const gone = s.fns[at];
  const id = gone ? fnId(gone) : "";
  const fns = s.fns.filter((_, i) => i !== at);
  const placed = s.placed.filter((p) => p.f !== id && !("g" in p && p.g === id));
  const k = s.entry.kind;
  return { ...s, fns, placed, tool: null, entry: { open: false, at: fns.length, field: 0, text: defaultFields(k), cursor: 0, kind: k, n: nextFreeN(fns, k) } };
}

function entryKey(key: string): void {
  const s = gs()!;
  const e = s.entry;
  if (key.startsWith("ins:") || KEY_TEXT[key]) {
    const text = key.startsWith("ins:") ? key.slice(4) : KEY_TEXT[key];
    return set((st) => insertText(st, text));
  }
  const field = e.text[e.field];
  switch (key) {
    case "left":
      return set((st) => ({ ...st, entry: { ...st.entry, cursor: Math.max(0, e.cursor - 1) } }));
    case "right":
      return set((st) => ({ ...st, entry: { ...st.entry, cursor: Math.min(field.length, e.cursor + 1) } }));
    case "del":
      if (e.cursor === 0) return;
      return set((st) => {
        const t = st.entry.text.slice();
        t[e.field] = field.slice(0, e.cursor - 1) + field.slice(e.cursor);
        return { ...st, entry: { ...st.entry, text: t, cursor: e.cursor - 1 } };
      });
    case "clear":
      return set((st) => {
        const t = st.entry.text.slice();
        t[e.field] = "";
        return { ...st, entry: { ...st.entry, text: t, cursor: 0 } };
      });
    case "enter":
    case "approx": {
      // inside a multi-field entry, enter on a later field still commits the whole function
      const next = commitEntry(s);
      if (next) set(() => next);
      return;
    }
    case "esc":
    case "tab":
      return set((st) => ({ ...st, entry: { ...st.entry, open: false } }));
    case "down":
    case "up": {
      const d = key === "down" ? 1 : -1;
      const nf = fieldLabels(e.kind, e.n).length;
      if (e.field + d >= 0 && e.field + d < nf)
        return set((st) => ({ ...st, entry: { ...st.entry, field: e.field + d, cursor: st.entry.text[e.field + d].length } }));
      // move to the previous/next function; keep edits only if they parse
      const target = e.at + d;
      if (target < 0 || target > s.fns.length) return;
      const changed = JSON.stringify(e.text) !== JSON.stringify(s.fns[e.at] ? fieldsOf(s.fns[e.at]) : defaultFields(e.kind));
      let base: GraphsState = s;
      if (changed) {
        const c = commitEntry(s);
        if (!c) return;
        base = c;
      }
      const t2 = Math.min(target, base.fns.length);
      set(() => openEntry(base, t2, e.kind));
      return;
    }
  }
}

// ---------- tools: trace, analysis, zoom box ----------

function traceables(c: Compiled): string[] {
  return [
    ...[...c.f.values()].filter((e) => !e.fn.hidden).map((e) => fnId(e.fn)),
    ...c.par.filter((p) => !p.fn.hidden).map((p) => fnId(p.fn)),
    ...c.pol.filter((p) => !p.fn.hidden).map((p) => fnId(p.fn)),
    ...c.seq.filter((p) => !p.fn.hidden).map((p) => fnId(p.fn)),
  ];
}

function stepFor(s: GraphsState, c: Compiled, id: string): number {
  const par = c.par.find((p) => fnId(p.fn) === id) ?? c.pol.find((p) => fnId(p.fn) === id);
  if (par) return par.tstep > 0 ? par.tstep : 0.1;
  const seq = c.seq.find((p) => fnId(p.fn) === id);
  if (seq) return Math.max(1, Math.round(evalNumber(seq.fn.nstep)));
  if (s.traceStep) return s.traceStep;
  return (s.win.xmax - s.win.xmin) / 100;
}

function startX(s: GraphsState, c: Compiled, id: string): number {
  const par = c.par.find((p) => fnId(p.fn) === id) ?? c.pol.find((p) => fnId(p.fn) === id);
  if (par) return par.tmin;
  const seq = c.seq.find((p) => fnId(p.fn) === id);
  if (seq) return seq.points[0]?.[0] ?? 1;
  const mid = (s.win.xmin + s.win.xmax) / 2;
  const st = stepFor(s, c, id);
  return Math.round(mid / st) * st;
}

export function startTrace(all = false) {
  const s = gs();
  if (!s) return;
  const c = compiled(s);
  const ids = traceables(c);
  if (!ids.length) return showError("There is no graph to trace. Enter a function first.", "Trace");
  const f = ids[0];
  set((st) => ({ ...st, entry: { ...st.entry, open: false }, typed: null, tool: { kind: "trace", f, x: startX(st, c, f), all: all && c.f.size > 0 } }));
}

export function startAnalysis(what: AnalysisKind) {
  const s = gs();
  if (!s) return;
  const c = compiled(s);
  const ids = analysable(c);
  if (!ids.length) return showError("Analyse Graph works on function graphs f(x). Enter one first.", "Analyse Graph");
  if (what === "inter" && ids.length < 2) return showError("Intersection needs two function graphs.", "Analyse Graph");
  const mid = (s.win.xmin + s.win.xmax) / 2;
  let tool: Tool = { kind: "analyse", what, step: "graph", f: ids[0], g: null, lower: null, x: mid };
  // skip "graph?" when the choice is obvious, as the handheld does
  if (ids.length === 1) tool = { ...tool, step: what === "dydx" ? "point" : what === "area" ? "graph2" : "lower" };
  if (what === "area" && ids.length === 1) tool = { ...tool, g: null, step: "lower" };
  if ((what === "inter" || what === "area") && ids.length === 2) tool = { ...tool, f: ids[0], g: ids[1], step: "lower" };
  set((st) => ({ ...st, entry: { ...st.entry, open: false }, typed: null, tool }));
}

export function startZoomBox() {
  set((s) => ({
    ...s,
    entry: { ...s.entry, open: false },
    tool: { kind: "zoombox", corner: null, x: (s.win.xmin + s.win.xmax) / 2, y: (s.win.ymin + s.win.ymax) / 2 },
  }));
}

/** Snap a trace to a nearby zero/turning point when automatic points of interest are on. */
function traceMove(s: GraphsState, c: Compiled, t: Tool & { kind: "trace" }, x: number): Tool {
  const F = c.f.get(t.f)?.eval;
  if (!F || !s.settings.autoPOI || t.all) return { ...t, x, poi: undefined };
  const hit = nearbyPOI(F, t.x, x);
  if (hit && Math.abs(hit.x - t.x) > 1e-12) return { ...t, x: hit.x, poi: hit.tag };
  return { ...t, x, poi: undefined };
}

function placeAnalysis(s: GraphsState, t: Tool & { kind: "analyse" }, a: number, b: number): GraphsState {
  const id = uidp();
  let p: Placed;
  if (t.what === "inter") p = { id, kind: "inter", f: t.f!, g: t.g!, a, b };
  else if (t.what === "integral") p = { id, kind: "integral", f: t.f!, a, b };
  else if (t.what === "area") p = { id, kind: "area", f: t.f!, g: t.g, a, b };
  else if (t.what === "dydx") p = { id, kind: "dydx", f: t.f!, x: a };
  else p = { id, kind: t.what as "zero" | "min" | "max" | "inflection", f: t.f!, a, b };
  const c = compiled(s);
  const r = computePlaced(c, p);
  if (!r.ok) {
    const what = { zero: "zero", min: "minimum", max: "maximum", inter: "intersection", inflection: "point of inflection" }[t.what as string];
    showError(what ? `No ${what} found between those bounds.` : "Couldn't calculate that here.", "Analyse Graph");
    return { ...s, tool: { ...t, step: "lower", lower: null } };
  }
  const ids = analysable(c);
  // the tool stays active for another go, as on the handheld
  const again: Tool =
    t.what === "dydx"
      ? { ...t, step: "point" }
      : { ...t, step: ids.length === 1 || ((t.what === "inter" || t.what === "area") && ids.length === 2) ? "lower" : "graph", lower: null };
  return { ...s, placed: [...s.placed, p], tool: again };
}

/** Confirm the current analysis step at x (from enter, click or a typed value). */
function analyseAt(s: GraphsState, t: Tool & { kind: "analyse" }, x: number): GraphsState {
  switch (t.step) {
    case "graph": {
      const two = t.what === "inter" || t.what === "area";
      return { ...s, tool: { ...t, step: two ? "graph2" : t.what === "dydx" ? "point" : "lower", g: two ? null : t.g } };
    }
    case "graph2":
      if (t.what === "inter" && (!t.g || t.g === t.f)) return s;
      return { ...s, tool: { ...t, step: "lower" } };
    case "point":
      return placeAnalysis(s, t, x, x);
    case "lower":
      return { ...s, tool: { ...t, step: "upper", lower: x, x } };
    case "upper":
      if (t.lower === null || Math.abs(x - t.lower) < 1e-12) return s;
      return placeAnalysis(s, t, Math.min(t.lower, x), Math.max(t.lower, x));
  }
}

function cycleGraph(s: GraphsState, t: Tool & { kind: "analyse" }, d: number): GraphsState {
  const ids = analysable(compiled(s));
  if (t.step === "graph") {
    const i = ids.indexOf(t.f ?? "");
    return { ...s, tool: { ...t, f: ids[(i + d + ids.length) % ids.length] } };
  }
  // second graph: other functions, plus the x-axis for Bounded Area
  const opts: (string | null)[] = ids.filter((id) => id !== t.f);
  if (t.what === "area") opts.push(null);
  const i = opts.indexOf(t.g);
  return { ...s, tool: { ...t, g: opts[(i + d + opts.length) % opts.length] ?? null } };
}

const NUMERIC = /^[0-9.]$/;

function toolKey(key: string): boolean {
  const s = gs()!;
  const t = s.tool;
  if (!t) return false;
  const c = compiled(s);

  // typing a number jumps straight to that x (or t)
  const typing = t.kind !== "zoombox" && !(t.kind === "analyse" && (t.step === "graph" || t.step === "graph2"));
  if (typing) {
    const ch = key.startsWith("ins:") ? key.slice(4) : key === "neg" ? "-" : key === "pi" ? "π" : "";
    if (ch && (NUMERIC.test(ch) || ch === "-" || ch === "π" || ch === "/" || ch === "E")) {
      set((st) => ({ ...st, typed: (st.typed ?? "") + ch }));
      return true;
    }
    if (s.typed !== null && key === "del") {
      set((st) => ({ ...st, typed: st.typed!.length > 1 ? st.typed!.slice(0, -1) : null }));
      return true;
    }
    if (s.typed !== null && key === "esc") {
      set((st) => ({ ...st, typed: null }));
      return true;
    }
  }
  if (key === "esc") {
    set((st) => ({ ...st, tool: null, typed: null }));
    return true;
  }
  const typedX = s.typed !== null ? evalNumber(s.typed, degrees()) : null;
  if (typedX !== null && !Number.isFinite(typedX) && (key === "enter" || key === "click")) {
    showError("Enter a number", "Error");
    set((st) => ({ ...st, typed: null }));
    return true;
  }

  if (t.kind === "trace") {
    const ids = traceables(c);
    const st = stepFor(s, c, t.f);
    if (key === "left" || key === "right") {
      const nx = t.x + (key === "right" ? st : -st);
      set((g) => ({ ...g, tool: traceMove(g, c, t, nx), typed: null }));
      if (c.f.has(t.f)) keepVisible(nx);
      return true;
    }
    if (key === "up" || key === "down") {
      const i = ids.indexOf(t.f);
      const f = ids[(i + (key === "down" ? 1 : -1) + ids.length) % ids.length];
      const sameKind = c.f.has(f) && c.f.has(t.f);
      set((g) => ({ ...g, tool: { ...t, f, x: sameKind ? t.x : startX(g, c, f), poi: undefined } }));
      return true;
    }
    if (key === "enter" || key === "click") {
      if (typedX !== null) {
        set((g) => ({ ...g, tool: { ...t, x: typedX, poi: undefined }, typed: null }));
        if (c.f.has(t.f)) keepVisible(typedX);
        return true;
      }
      if (c.f.has(t.f) && Number.isFinite(c.f.get(t.f)!.eval(t.x)))
        set((g) => ({ ...g, placed: [...g.placed, { id: uidp(), kind: "point", f: t.f, x: t.x }] }));
      return true;
    }
    return true;
  }

  if (t.kind === "analyse") {
    const st = s.traceStep ?? (s.win.xmax - s.win.xmin) / 100;
    if (t.step === "graph" || t.step === "graph2") {
      if (key === "up" || key === "down" || key === "left" || key === "right") {
        set((g) => cycleGraph(g, t, key === "down" || key === "right" ? 1 : -1));
        return true;
      }
      if (key === "enter" || key === "click") {
        set((g) => analyseAt(g, t, t.x));
        return true;
      }
      return true;
    }
    if (key === "left" || key === "right") {
      const nx = t.x + (key === "right" ? st : -st);
      set((g) => ({ ...g, tool: { ...t, x: nx }, typed: null }));
      keepVisible(nx);
      return true;
    }
    if (key === "enter" || key === "click") {
      const x = typedX ?? t.x;
      set((g) => analyseAt({ ...g, typed: null }, { ...t, x }, x));
      return true;
    }
    return true;
  }

  if (t.kind === "zoombox") {
    const dx = (s.win.xmax - s.win.xmin) / 40, dy = (s.win.ymax - s.win.ymin) / 30;
    const mv: Record<string, [number, number]> = { left: [-dx, 0], right: [dx, 0], up: [0, dy], down: [0, -dy] };
    if (mv[key]) {
      set((g) => ({ ...g, tool: { ...t, x: t.x + mv[key][0], y: t.y + mv[key][1] } }));
      return true;
    }
    if (key === "enter" || key === "click") {
      set((g) => zoomBoxAt(g, t, t.x, t.y));
      return true;
    }
    return true;
  }
  return false;
}

function zoomBoxAt(s: GraphsState, t: Tool & { kind: "zoombox" }, x: number, y: number): GraphsState {
  if (!t.corner) return { ...s, tool: { ...t, corner: [x, y], x, y } };
  const [x0, y0] = t.corner;
  if (Math.abs(x - x0) < 1e-12 || Math.abs(y - y0) < 1e-12) return s;
  return { ...s, tool: null, win: { ...s.win, xmin: Math.min(x0, x), xmax: Math.max(x0, x), ymin: Math.min(y0, y), ymax: Math.max(y0, y) } };
}

/** Pan so the cursor x stays on screen while tracing. */
function keepVisible(x: number) {
  set((s) => {
    const w = s.win, span = w.xmax - w.xmin;
    if (x >= w.xmin && x <= w.xmax) return s;
    const shift = x < w.xmin ? x - w.xmin - span * 0.1 : x - w.xmax + span * 0.1;
    return { ...s, win: { ...w, xmin: w.xmin + shift, xmax: w.xmax + shift } };
  });
}

// ---------- dialogs drawn by the Graphs page ----------

const DIGIT_OPTS: Digits[] = [
  ...Array.from({ length: 12 }, (_, i) => ({ mode: "float" as const, n: i + 1 })),
  ...Array.from({ length: 13 }, (_, i) => ({ mode: "fix" as const, n: i })),
];
export const digitsLabel = (d: Digits) => (d.mode === "float" ? `Float ${d.n}` : `Fix ${d.n}`);

export const WINDOW_FIELDS = ["XMin:", "XMax:", "XScale:", "YMin:", "YMax:", "YScale:"];
export const SETTINGS_FIELDS = ["Display Digits:", "Grid:", "Axes:", "Show Axis End Values:", "Find Points of Interest:", "Show Function Labels:"];
export const TABLE_FIELDS = ["Table Start:", "Table Step:"];

const tidyNum = (v: number) => String(Math.round(v * 1e6) / 1e6);

export function openWindowDialog() {
  set((s) => ({
    ...s,
    dialog: {
      kind: "window",
      field: 0,
      values: [tidyNum(s.win.xmin), tidyNum(s.win.xmax), s.win.xscl === null ? "Auto" : tidyNum(s.win.xscl), tidyNum(s.win.ymin), tidyNum(s.win.ymax), s.win.yscl === null ? "Auto" : tidyNum(s.win.yscl)],
    },
  }));
}

export function openSettingsDialog() {
  set((s) => ({ ...s, dialog: { kind: "settings", field: 0, draft: { ...s.settings } } }));
}

export function openTableDialog() {
  set((s) => ({ ...s, dialog: { kind: "table", field: 0, values: [tidyNum(s.table?.start ?? 0), tidyNum(s.table?.step ?? 1)] } }));
}

function dialogKey(key: string) {
  const s = gs()!;
  const d = s.dialog!;
  const n = d.kind === "window" ? 6 : d.kind === "table" ? 2 : SETTINGS_FIELDS.length;
  const close = () => set((st) => ({ ...st, dialog: null }));
  if (key === "esc") return close();
  if (key === "up" || key === "down" || key === "tab") {
    const dir = key === "up" ? -1 : 1;
    return set((st) => ({ ...st, dialog: { ...d, field: (d.field + dir + n) % n } as typeof d }));
  }
  if (d.kind === "settings") {
    if (key === "left" || key === "right" || key === "click") {
      const dir = key === "left" ? -1 : 1;
      const dr = { ...d.draft };
      if (d.field === 0) {
        const i = DIGIT_OPTS.findIndex((o) => o.mode === dr.digits.mode && o.n === dr.digits.n);
        dr.digits = DIGIT_OPTS[(i + dir + DIGIT_OPTS.length) % DIGIT_OPTS.length];
      }
      if (d.field === 1) {
        const g = ["none", "dot", "line"] as const;
        dr.grid = g[(g.indexOf(dr.grid) + dir + 3) % 3];
      }
      if (d.field === 2) dr.axes = !dr.axes;
      if (d.field === 3) dr.endValues = !dr.endValues;
      if (d.field === 4) dr.autoPOI = !dr.autoPOI;
      if (d.field === 5) dr.labels = !dr.labels;
      return set((st) => ({ ...st, dialog: { ...d, draft: dr } }));
    }
    if (key === "enter") return set((st) => ({ ...st, settings: d.draft, dialog: null }));
    return;
  }
  // text fields
  const values = d.values.slice();
  const v = values[d.field];
  if (key.startsWith("ins:") || key === "neg" || key === "pi") {
    const ch = key === "neg" ? "-" : key === "pi" ? "π" : key.slice(4);
    values[d.field] = (v === "Auto" ? "" : v) + ch;
    return set((st) => ({ ...st, dialog: { ...d, values, error: undefined } }));
  }
  if (key === "del" || key === "clear") {
    values[d.field] = key === "clear" || v === "Auto" ? "" : v.slice(0, -1);
    return set((st) => ({ ...st, dialog: { ...d, values } }));
  }
  if (key !== "enter") return;
  const deg = degrees();
  if (d.kind === "table") {
    const [start, step] = values.map((x) => evalNumber(x, deg));
    if (!Number.isFinite(start) || !(step > 0)) return set((st) => ({ ...st, dialog: { ...d, error: "Start must be a number and step more than 0" } }));
    return set((st) => ({ ...st, dialog: null, table: { open: true, start, step, row: 0 } }));
  }
  const num = (i: number) => evalNumber(values[i], deg);
  const scl = (i: number) => (/^\s*(auto)?\s*$/i.test(values[i]) ? null : num(i));
  const w: Win = { xmin: num(0), xmax: num(1), xscl: scl(2), ymin: num(3), ymax: num(4), yscl: scl(5) };
  const bad =
    ![w.xmin, w.xmax, w.ymin, w.ymax].every(Number.isFinite) || w.xmin >= w.xmax || w.ymin >= w.ymax
      ? "Min must be less than Max"
      : (w.xscl !== null && !(w.xscl > 0)) || (w.yscl !== null && !(w.yscl > 0))
        ? "Scale must be Auto or more than 0"
        : null;
  if (bad) return set((st) => ({ ...st, dialog: { ...d, error: bad } }));
  set((st) => ({ ...st, win: w, dialog: null }));
}

// ---------- table ----------

export function toggleTable(open: boolean) {
  set((s) => ({ ...s, table: open ? { open: true, start: s.table?.start ?? 0, step: s.table?.step ?? 1, row: 0 } : null, focus: open ? "table" : "graph" }));
}

function tableKey(key: string): boolean {
  const s = gs()!;
  if (!s.table || s.focus !== "table") return false;
  if (key === "up" || key === "down") {
    set((st) => ({ ...st, table: { ...st.table!, row: st.table!.row + (key === "down" ? 1 : -1) } }));
    return true;
  }
  if (key === "esc" || key === "tab") {
    set((st) => ({ ...st, focus: "graph" }));
    return true;
  }
  return false;
}

// ---------- window changes ----------

export function setWin(fn: (w: Win, s: GraphsState) => Win) {
  set((s) => ({ ...s, win: fn(s.win, s) }));
}

export function zoom(kind: string) {
  const s = gs();
  if (!s) return;
  const c = compiled(s);
  const { W, H } = plotSize;
  setWin((w) => {
    const cx = (w.xmin + w.xmax) / 2, cy = (w.ymin + w.ymax) / 2;
    switch (kind) {
      case "in": return zoomAbout(w, cx, cy, 0.5);
      case "out": return zoomAbout(w, cx, cy, 2);
      case "standard": return { ...STANDARD_WIN };
      case "quad1": return { ...w, xmin: 0, xmax: 20, ymin: 0, ymax: 13.34, xscl: null, yscl: null };
      case "user": return s.userWin ?? w;
      case "trig": return { xmin: -4 * Math.PI, xmax: 4 * Math.PI, ymin: -4, ymax: 4, xscl: Math.PI / 2, yscl: 1 };
      case "fit": return zoomFit(w, c);
      case "zero": return zoomZero(w, c);
      case "square": return zoomSquare(w, W, H);
      case "decimal":
        return { ...w, xmin: cx - 0.05 * W, xmax: cx + 0.05 * W, ymin: cy - 0.05 * H, ymax: cy + 0.05 * H };
    }
    return w;
  });
}

// ---------- mouse ----------

const lastPointer = { x: NaN, y: NaN };

/** Pointer moved over the plot (in graph units). Drives bound/trace cursors. */
export function pointerAt(x: number, y: number) {
  lastPointer.x = x;
  lastPointer.y = y;
  const s = gs();
  const t = s?.tool;
  if (!s || !t) return;
  if (t.kind === "analyse" && (t.step === "lower" || t.step === "upper" || t.step === "point")) set((g) => ({ ...g, tool: { ...t, x }, typed: null }));
  else if (t.kind === "analyse") {
    // hovering picks the nearest graph
    const c = compiled(s);
    const near = nearestFn(c, x, y, s);
    if (!near) return;
    if (t.step === "graph" && near !== t.f) set((g) => ({ ...g, tool: { ...t, f: near } }));
    if (t.step === "graph2" && near !== t.f && near !== t.g) set((g) => ({ ...g, tool: { ...t, g: near } }));
  } else if (t.kind === "zoombox") set((g) => ({ ...g, tool: { ...t, x, y } }));
}

function nearestFn(c: Compiled, x: number, y: number, s: GraphsState): string | null {
  let best: string | null = null, bestD = (s.win.ymax - s.win.ymin) * 0.08;
  for (const id of analysable(c)) {
    const d = Math.abs(c.f.get(id)!.eval(x) - y);
    if (d < bestD) { bestD = d; best = id; }
  }
  return best;
}

/** Click on the plot. Returns true if a tool used it (so the view won't start a pan). */
export function clickAt(x: number, y: number): boolean {
  const s = gs();
  const t = s?.tool;
  if (!s || !t) return false;
  if (t.kind === "trace") {
    const c = compiled(s);
    if (c.f.has(t.f)) set((g) => ({ ...g, tool: traceMove(g, c, { ...t, x }, x), typed: null }));
    return true;
  }
  if (t.kind === "analyse") {
    if (t.step === "graph" || t.step === "graph2") {
      const near = nearestFn(compiled(s), x, y, s);
      if (t.step === "graph" && near) return set((g) => analyseAt(g, { ...t, f: near }, x)), true;
      if (t.step === "graph2") {
        const axisHit = t.what === "area" && Math.abs(y) < (s.win.ymax - s.win.ymin) * 0.04;
        if (near && near !== t.f) return set((g) => analyseAt(g, { ...t, g: near }, x)), true;
        if (axisHit) return set((g) => analyseAt(g, { ...t, g: null }, x)), true;
      }
      return true;
    }
    set((g) => analyseAt({ ...g, typed: null }, { ...t, x }, x));
    return true;
  }
  if (t.kind === "zoombox") {
    set((g) => zoomBoxAt(g, t, x, y));
    return true;
  }
  return false;
}

export function panBy(dx: number, dy: number) {
  setWin((w) => ({ ...w, xmin: w.xmin + dx, xmax: w.xmax + dx, ymin: w.ymin + dy, ymax: w.ymax + dy }));
}

export function wheelZoom(x: number, y: number, factor: number) {
  setWin((w) => zoomAbout(w, x, y, factor));
}

/** Click on a function label to edit it. */
export function editFn(id: string) {
  set((s) => {
    const at = s.fns.findIndex((f) => fnId(f) === id);
    return at < 0 ? s : openEntry(s, at);
  });
}

// ---------- the key handler ----------

export function graphsKey(key: string) {
  const s = gs();
  if (!s) return;
  if (s.dialog) return dialogKey(key);
  if (s.tool && toolKey(key)) return;
  if (s.entry.open) return entryKey(key);
  if (tableKey(key)) return;

  const span = s.win.xmax - s.win.xmin, hspan = s.win.ymax - s.win.ymin;
  switch (key) {
    case "left": return panBy(-span / 20, 0);
    case "right": return panBy(span / 20, 0);
    case "up": return panBy(0, hspan / 20);
    case "down": return panBy(0, -hspan / 20);
    case "tab":
      if (s.table && s.focus === "graph") return set((st) => ({ ...st, focus: "table" }));
      return set((st) => openEntry(st, Math.min(st.entry.at, st.fns.length)));
    case "enter":
      return set((st) => openEntry(st, Math.min(st.entry.at, st.fns.length)));
    case "esc":
      return;
  }
  // typing anything starts a new function on the entry line
  if (key.startsWith("ins:") || KEY_TEXT[key]) {
    set((st) => openEntry(st, st.fns.length));
    entryKey(key);
  }
}

// ---------- menus ----------

const later = (label: string): MenuItem => ({ label, disabled: true });

export function graphsMenu(): MenuItem[] {
  const s = gs() ?? newGraphs();
  const fns = s.fns;
  const current = s.fns[s.entry.at] ?? s.fns[s.fns.length - 1];
  const name = (f: GraphFn) => ({ f: "f", par: "x", pol: "r", seq: "u" }[f.kind] + f.n);
  return [
    {
      label: "Actions",
      icon: "actions",
      sub: [
        { label: "Delete All Results", run: () => set((st) => ({ ...st, placed: [], tool: null })), disabled: !s.placed.length },
        { label: "Delete Last Result", run: () => set((st) => ({ ...st, placed: st.placed.slice(0, -1) })), disabled: !s.placed.length },
        {
          label: "Hide/Show",
          disabled: !fns.length,
          sub: fns.map((f, i) => ({
            label: `${f.hidden ? "Show" : "Hide"} ${name(f)}`,
            run: () => set((st) => ({ ...st, fns: st.fns.map((g, j) => (j === i ? { ...g, hidden: !g.hidden } : g)) })),
          })),
        },
        {
          label: "Colour",
          disabled: !current,
          sub: COLORS.map((col, i) => ({
            label: COLOR_NAMES[i],
            run: () => set((st) => ({ ...st, fns: st.fns.map((g) => (g === current ? { ...g, color: col } : g)) })),
          })),
        },
        { label: "Delete Function", disabled: !current, sub: fns.map((f, i) => ({ label: name(f), run: () => set((st) => dropFn(st, i)) })) },
        { label: "Clear All", run: () => set((st) => ({ ...newGraphs(), win: st.win, settings: st.settings })), disabled: !fns.length },
      ],
    },
    {
      label: "View",
      icon: "view",
      sub: [
        { label: s.settings.axes ? "Hide Axes" : "Show Axes", run: () => set((st) => ({ ...st, settings: { ...st.settings, axes: !st.settings.axes } })) },
        {
          label: s.entry.open ? "Hide Entry Line" : "Show Entry Line",
          run: () => set((st) => (st.entry.open ? { ...st, entry: { ...st.entry, open: false } } : openEntry(st, Math.min(st.entry.at, st.fns.length)))),
        },
        {
          label: s.settings.endValues ? "Hide Axis End Values" : "Show Axis End Values",
          run: () => set((st) => ({ ...st, settings: { ...st.settings, endValues: !st.settings.endValues } })),
        },
        {
          label: "Grid",
          sub: (["none", "dot", "line"] as const).map((g) => ({
            label: { none: "No Grid", dot: "Dot Grid", line: "Lined Grid" }[g],
            run: () => set((st) => ({ ...st, settings: { ...st.settings, grid: g } })),
          })),
        },
        {
          label: s.settings.labels ? "Hide Function Labels" : "Show Function Labels",
          run: () => set((st) => ({ ...st, settings: { ...st.settings, labels: !st.settings.labels } })),
        },
      ],
    },
    {
      label: "Graph Entry/Edit",
      icon: "graphentry",
      sub: [
        { label: "Function", run: () => newEntry("f") },
        later("Equation"),
        { label: "Parametric", run: () => newEntry("par") },
        { label: "Polar", run: () => newEntry("pol") },
        later("Scatter Plot"),
        { label: "Sequence", run: () => newEntry("seq") },
        later("Diff Eq"),
        later("Relation"),
      ],
    },
    {
      label: "Window/Zoom",
      icon: "zoom",
      sub: [
        { label: "Window Settings…", run: openWindowDialog },
        { label: "Zoom – Box", run: startZoomBox },
        { label: "Zoom – In", run: () => zoom("in") },
        { label: "Zoom – Out", run: () => zoom("out") },
        { label: "Zoom – Standard", run: () => zoom("standard") },
        { label: "Zoom – Quadrant 1", run: () => zoom("quad1") },
        { label: "Zoom – User", run: () => zoom("user"), disabled: !s.userWin },
        { label: "Zoom – Trig", run: () => zoom("trig") },
        later("Zoom – Data"),
        { label: "Zoom – Fit", run: () => zoom("fit") },
        { label: "Zoom – 0", run: () => zoom("zero") },
        { label: "Zoom – Decimal", run: () => zoom("decimal") },
        { label: "Zoom – Square", run: () => zoom("square") },
        { label: "Save as Zoom – User", run: () => set((st) => ({ ...st, userWin: { ...st.win } })) },
      ],
    },
    {
      label: "Trace",
      icon: "trace",
      sub: [
        { label: "Graph Trace", run: () => startTrace(false) },
        { label: "Trace All", run: () => startTrace(true) },
        {
          label: "Trace Step…",
          run: () =>
            import("../../state/actions").then(({ showDialog }) =>
              showDialog({
                kind: "prompt",
                title: "Trace Step",
                label: "Step (or Auto):",
                value: s.traceStep === null ? "Auto" : String(s.traceStep),
                onOk: (v) => {
                  if (/^auto$/i.test(v)) return set((st) => ({ ...st, traceStep: null }));
                  const n = evalNumber(v.replace(/^Auto/i, ""), degrees());
                  if (!(n > 0)) return showError("Step must be more than 0");
                  set((st) => ({ ...st, traceStep: n }));
                },
              }),
            ),
        },
      ],
    },
    {
      label: "Analyse Graph",
      icon: "analyse",
      sub: [
        { label: "Zero", run: () => startAnalysis("zero") },
        { label: "Minimum", run: () => startAnalysis("min") },
        { label: "Maximum", run: () => startAnalysis("max") },
        { label: "Intersection", run: () => startAnalysis("inter") },
        { label: "dy/dx", run: () => startAnalysis("dydx") },
        { label: "Integral", run: () => startAnalysis("integral") },
        later("Analyse Conics"),
        { label: "Bounded Area", run: () => startAnalysis("area") },
        { label: "Inflection", run: () => startAnalysis("inflection") },
      ],
    },
    {
      label: "Table",
      icon: "table",
      sub: [
        { label: "Split-screen Table", run: () => toggleTable(true), disabled: !!s.table },
        { label: "Remove Table", run: () => toggleTable(false), disabled: !s.table },
        { label: "Edit Table Settings…", run: openTableDialog },
      ],
    },
    { label: "Settings…", icon: "settings", run: openSettingsDialog },
  ];
}
