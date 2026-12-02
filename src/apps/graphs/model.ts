// Graphs page state (plain JSON, saved with documents) and the maths that
// turns it into plottable functions and analysis results.

import { compileFn, ExprError, type Fn1, parse, prettify } from "./expr";
import { allZeros, derivative, findExtremum, findInflection, findZero, integrate } from "./numeric";
import type { Digits } from "./format";

export type Rel = "=" | ">" | "<" | ">=" | "<=";

export type GraphFn =
  | { kind: "f"; n: number; expr: string; rel: Rel; color: string; hidden?: boolean }
  | { kind: "par"; n: number; x: string; y: string; tmin: string; tmax: string; tstep: string; color: string; hidden?: boolean }
  | { kind: "pol"; n: number; expr: string; tmin: string; tmax: string; tstep: string; color: string; hidden?: boolean }
  | { kind: "seq"; n: number; expr: string; init: string; nmin: string; nmax: string; nstep: string; color: string; hidden?: boolean };

export type FnKind = GraphFn["kind"];

export type Win = { xmin: number; xmax: number; ymin: number; ymax: number; xscl: number | null; yscl: number | null };

export type AnalysisKind = "zero" | "min" | "max" | "inter" | "dydx" | "integral" | "area" | "inflection";

/** A result left on the graph. Bounds are stored so the result follows edits to the function. */
export type Placed =
  | { id: string; kind: "zero" | "min" | "max" | "inflection"; f: string; a: number; b: number }
  | { id: string; kind: "inter"; f: string; g: string; a: number; b: number }
  | { id: string; kind: "dydx" | "point"; f: string; x: number }
  | { id: string; kind: "integral"; f: string; a: number; b: number }
  | { id: string; kind: "area"; f: string; g: string | null; a: number; b: number };

/** Interactive tools: trace, analysis steps, zoom box. Kept in page state so keys can drive them. */
export type Tool =
  | { kind: "trace"; f: string; x: number; all: boolean; poi?: string }
  | {
      kind: "analyse";
      what: AnalysisKind;
      step: "graph" | "graph2" | "lower" | "upper" | "point";
      f: string | null;
      g: string | null; // second graph, or null for the x-axis (Bounded Area)
      lower: number | null;
      x: number; // cursor x
    }
  | { kind: "zoombox"; corner: [number, number] | null; x: number; y: number };

export type GraphsSettings = {
  digits: Digits;
  grid: "none" | "dot" | "line";
  axes: boolean;
  endValues: boolean;
  autoPOI: boolean;
  labels: boolean;
};

export type GraphsState = {
  fns: GraphFn[];
  win: Win;
  userWin?: Win; // "Zoom – User"
  settings: GraphsSettings;
  placed: Placed[];
  entry: { open: boolean; at: number; field: number; text: string[]; cursor: number; kind: FnKind; n: number };
  tool: Tool | null;
  typed: string | null; // a number being typed during trace/analysis (jump to x)
  traceStep: number | null; // null = automatic
  table: { open: boolean; start: number; step: number; row: number } | null;
  dialog: GDialog | null;
  focus: "graph" | "table";
};

export type GDialog =
  | { kind: "window"; field: number; values: string[]; error?: string }
  | { kind: "settings"; field: number; draft: GraphsSettings }
  | { kind: "table"; field: number; values: string[]; error?: string };

export const COLORS = ["#1c3fb0", "#c8281e", "#0b8a3a", "#7a2fb5", "#d26a00", "#008b8b", "#b0207a", "#5a5a5a"];
export const COLOR_NAMES = ["Blue", "Red", "Green", "Purple", "Orange", "Teal", "Magenta", "Grey"];

export const STANDARD_WIN: Win = { xmin: -10, xmax: 10, ymin: -6.67, ymax: 6.67, xscl: null, yscl: null };

export const DEFAULT_GRAPH_SETTINGS: GraphsSettings = {
  digits: { mode: "float", n: 3 },
  grid: "none",
  axes: true,
  endValues: true,
  autoPOI: true,
  labels: true,
};

export function newGraphs(): GraphsState {
  return {
    fns: [],
    win: { ...STANDARD_WIN },
    settings: { ...DEFAULT_GRAPH_SETTINGS },
    placed: [],
    entry: { open: true, at: 0, field: 0, text: [""], cursor: 0, kind: "f", n: 1 },
    tool: null,
    typed: null,
    traceStep: null,
    table: null,
    dialog: null,
    focus: "graph",
  };
}

// ---------- names and entry fields ----------

export const fnId = (f: { kind: FnKind; n: number }) => `${f.kind}${f.n}`;

export function fnName(f: { kind: FnKind; n: number }): string {
  return { f: "f", par: "x", pol: "r", seq: "u" }[f.kind] + f.n;
}

export function variableOf(kind: FnKind): string {
  return { f: "x", par: "t", pol: "θ", seq: "n" }[kind];
}

/** Labels for each entry-line field of a function kind. */
export function fieldLabels(kind: FnKind, n: number): string[] {
  switch (kind) {
    case "f": return [`f${n}(x)=`];
    case "par": return [`x${n}(t)=`, `y${n}(t)=`, "t min=", "t max=", "t step="];
    case "pol": return [`r${n}(θ)=`, "θ min=", "θ max=", "θ step="];
    case "seq": return [`u${n}(n)=`, "Initial Terms:", "n min=", "n max=", "n step="];
  }
}

export function fieldsOf(f: GraphFn): string[] {
  switch (f.kind) {
    case "f": return [relPrefix(f.rel) + f.expr];
    case "par": return [f.x, f.y, f.tmin, f.tmax, f.tstep];
    case "pol": return [f.expr, f.tmin, f.tmax, f.tstep];
    case "seq": return [f.expr, f.init, f.nmin, f.nmax, f.nstep];
  }
}

export function defaultFields(kind: FnKind): string[] {
  switch (kind) {
    case "f": return [""];
    case "par": return ["", "", "0", "6.28", "0.13"];
    case "pol": return ["", "0", "6.28", "0.13"];
    case "seq": return ["", "1", "1", "99", "1"];
  }
}

function relPrefix(rel: Rel): string {
  return rel === "=" ? "" : rel === ">=" ? "≥" : rel === "<=" ? "≤" : rel;
}

/** "≥x^2" → [">=", "x^2"]. Typing an inequality sign first turns f1(x)= into y>. */
export function splitRel(text: string): [Rel, string] {
  const m = /^\s*(>=|<=|≥|≤|>|<)/.exec(text);
  if (!m) return ["=", text];
  const r = m[1] === "≥" ? ">=" : m[1] === "≤" ? "<=" : (m[1] as Rel);
  return [r, text.slice(m[0].length)];
}

export function nextFreeN(fns: GraphFn[], kind: FnKind): number {
  const used = new Set(fns.filter((f) => f.kind === kind).map((f) => f.n));
  let n = 1;
  while (used.has(n)) n++;
  return n;
}

export function colorFor(fns: GraphFn[]): string {
  return COLORS[fns.length % COLORS.length];
}

/** Build a function from entry-line text. Throws ExprError with a readable message. */
export function buildFn(kind: FnKind, n: number, text: string[], color: string, degrees: boolean, others: GraphFn[]): GraphFn {
  const num = (s: string, what: string) => {
    const v = evalNumber(s, degrees);
    if (!Number.isFinite(v)) throw new ExprError(`${what} must be a number`);
    return s.trim();
  };
  const check = (src: string, v: string) => {
    if (!src.trim()) throw new ExprError("Enter an expression");
    const resolve = resolver([...others], degrees);
    compileFn(src, v, { degrees, resolve, vars: {} });
  };
  switch (kind) {
    case "f": {
      const [rel, expr] = splitRel(text[0]);
      // references to itself would loop forever
      if (new RegExp(`\\bf${n}\\(`).test(expr)) throw new ExprError("A function can't use itself");
      check(expr, "x");
      return { kind, n, expr: expr.trim(), rel, color };
    }
    case "par":
      check(text[0], "t");
      check(text[1], "t");
      return { kind, n, x: text[0].trim(), y: text[1].trim(), tmin: num(text[2], "t min"), tmax: num(text[3], "t max"), tstep: num(text[4], "t step"), color };
    case "pol":
      check(text[0], "θ");
      return { kind, n, expr: text[0].trim(), tmin: num(text[1], "θ min"), tmax: num(text[2], "θ max"), tstep: num(text[3], "θ step"), color };
    case "seq": {
      if (!text[0].trim()) throw new ExprError("Enter an expression");
      parse(text[0]);
      const init = text[1].split(",").map((s) => s.trim()).filter(Boolean);
      init.forEach((s) => num(s, "Initial term"));
      return { kind, n, expr: text[0].trim(), init: init.join(","), nmin: num(text[2], "n min"), nmax: num(text[3], "n max"), nstep: num(text[4], "n step"), color };
    }
  }
}

/** Evaluate a constant like "2π", "−10", "6.28". NaN if it isn't one. */
export function evalNumber(s: string, degrees = false): number {
  try {
    return compileFn(s, "_", { degrees })(0);
  } catch {
    return NaN;
  }
}

// ---------- compiled view of the page ----------

export type Compiled = {
  /** y = f(x) graphs by id ("f1"), with relation. */
  f: Map<string, { fn: GraphFn & { kind: "f" }; eval: Fn1 }>;
  par: { fn: GraphFn & { kind: "par" }; x: Fn1; y: Fn1; tmin: number; tmax: number; tstep: number }[];
  pol: { fn: GraphFn & { kind: "pol" }; r: Fn1; tmin: number; tmax: number; tstep: number }[];
  seq: { fn: GraphFn & { kind: "seq" }; points: [number, number][] }[];
  errors: Map<string, string>;
};

function resolver(fns: GraphFn[], degrees: boolean): (name: string) => Fn1 | undefined {
  const cache = new Map<string, Fn1>();
  const resolve = (name: string): Fn1 | undefined => {
    if (cache.has(name)) return cache.get(name);
    const f = fns.find((g) => g.kind === "f" && `f${g.n}` === name) as (GraphFn & { kind: "f" }) | undefined;
    if (!f) return undefined;
    let inner: Fn1 = () => NaN;
    const call: Fn1 = (v) => inner(v);
    cache.set(name, call);
    try {
      inner = compileFn(f.expr, "x", { degrees, resolve });
    } catch {
      inner = () => NaN;
    }
    return call;
  };
  return resolve;
}

export function compileAll(fns: GraphFn[], degrees: boolean): Compiled {
  const resolve = resolver(fns, degrees);
  const out: Compiled = { f: new Map(), par: [], pol: [], seq: [], errors: new Map() };
  for (const fn of fns) {
    try {
      if (fn.kind === "f") out.f.set(fnId(fn), { fn, eval: compileFn(fn.expr, "x", { degrees, resolve }) });
      else if (fn.kind === "par")
        out.par.push({
          fn,
          x: compileFn(fn.x, "t", { degrees, resolve }),
          y: compileFn(fn.y, "t", { degrees, resolve }),
          tmin: evalNumber(fn.tmin, degrees),
          tmax: evalNumber(fn.tmax, degrees),
          tstep: evalNumber(fn.tstep, degrees),
        });
      else if (fn.kind === "pol")
        out.pol.push({
          fn,
          r: compileFn(fn.expr, "θ", { degrees, resolve }),
          tmin: evalNumber(fn.tmin, degrees),
          tmax: evalNumber(fn.tmax, degrees),
          tstep: evalNumber(fn.tstep, degrees),
        });
      else out.seq.push({ fn, points: sequencePoints(fn, degrees, resolve) });
    } catch (e) {
      out.errors.set(fnId(fn), e instanceof Error ? e.message : String(e));
    }
  }
  return out;
}

/** Terms of a sequence u(n) = expr, where expr may use u(n−1), u(n−2)… */
export function sequencePoints(fn: GraphFn & { kind: "seq" }, degrees: boolean, resolve?: (name: string) => Fn1 | undefined): [number, number][] {
  const nmin = Math.round(evalNumber(fn.nmin)), nmax = Math.min(Math.round(evalNumber(fn.nmax)), nmin + 5000);
  const step = Math.max(1, Math.round(evalNumber(fn.nstep)));
  const init = fn.init ? fn.init.split(",").map((s) => evalNumber(s, degrees)) : [];
  const vals = new Map<number, number>();
  init.forEach((v, i) => vals.set(nmin + i, v));
  const self = `u${fn.n}`;
  const f = compileFn(fn.expr, "n", {
    degrees,
    resolve: (name) => (name === self ? (k: number) => vals.get(Math.round(k)) ?? NaN : resolve?.(name)),
  });
  const pts: [number, number][] = [];
  for (let n = nmin; n <= nmax; n++) {
    if (!vals.has(n)) vals.set(n, f(n));
    if ((n - nmin) % step === 0) pts.push([n, vals.get(n)!]);
  }
  return pts;
}

// ---------- analysis ----------

export type Result = { x: number; y: number; value?: number; label: string; ok: boolean };

/** Visible y=f(x) graphs (the only ones Analyse Graph works on). */
export function analysable(c: Compiled): string[] {
  return [...c.f.values()].filter((e) => !e.fn.hidden).map((e) => fnId(e.fn));
}

export function evalAt(c: Compiled, id: string, x: number): number {
  return c.f.get(id)?.eval(x) ?? NaN;
}

/** Compute a placed result from its stored bounds. */
export function computePlaced(c: Compiled, p: Placed): Result {
  const F = c.f.get(p.f)?.eval;
  const bad: Result = { x: NaN, y: NaN, label: "", ok: false };
  if (!F) return bad;
  switch (p.kind) {
    case "zero": {
      const x = findZero(F, p.a, p.b);
      return { x, y: 0, label: "", ok: Number.isFinite(x) };
    }
    case "min":
    case "max": {
      const x = findExtremum(F, p.a, p.b, p.kind);
      return { x, y: F(x), label: "", ok: Number.isFinite(x) && Number.isFinite(F(x)) };
    }
    case "inflection": {
      const x = findInflection(F, p.a, p.b);
      return { x, y: F(x), label: "", ok: Number.isFinite(x) };
    }
    case "inter": {
      const G = c.f.get(p.g)?.eval;
      if (!G) return bad;
      const x = findZero((t) => F(t) - G(t), p.a, p.b);
      return { x, y: F(x), label: "", ok: Number.isFinite(x) };
    }
    case "dydx":
    case "point": {
      const y = F(p.x);
      return { x: p.x, y, value: p.kind === "dydx" ? derivative(F, p.x) : undefined, label: "", ok: Number.isFinite(y) };
    }
    case "integral": {
      const v = integrate(F, Math.min(p.a, p.b), Math.max(p.a, p.b));
      return { x: (p.a + p.b) / 2, y: 0, value: v, label: "", ok: Number.isFinite(v) };
    }
    case "area": {
      const G = p.g ? c.f.get(p.g)?.eval : () => 0;
      if (!G) return bad;
      const lo = Math.min(p.a, p.b), hi = Math.max(p.a, p.b);
      const v = integrate((t) => Math.abs(F(t) - G(t)), lo, hi);
      return { x: (lo + hi) / 2, y: 0, value: v, label: "", ok: Number.isFinite(v) };
    }
  }
}

/** Points of interest near x on f: zeros and turning points, for the trace tooltip. */
export function nearbyPOI(F: Fn1, a: number, b: number): { x: number; tag: string } | null {
  const lo = Math.min(a, b), hi = Math.max(a, b);
  const z = allZeros(F, lo, hi, 4);
  if (z.length) return { x: z[0], tag: "zero" };
  const d0 = derivative(F, lo), d1 = derivative(F, hi);
  if (Number.isFinite(d0) && Number.isFinite(d1) && d0 * d1 < 0) {
    const kind = d0 < 0 ? "min" : "max";
    const x = findExtremum(F, lo, hi, kind);
    if (x > lo && x < hi) return { x, tag: kind === "min" ? "minimum" : "maximum" };
  }
  return null;
}

// ---------- window helpers ----------

export function zoomAbout(w: Win, cx: number, cy: number, factor: number): Win {
  return {
    ...w,
    xmin: cx - (cx - w.xmin) * factor,
    xmax: cx + (w.xmax - cx) * factor,
    ymin: cy - (cy - w.ymin) * factor,
    ymax: cy + (w.ymax - cy) * factor,
  };
}

/** Fit y to the visible functions over the current x range. */
export function zoomFit(w: Win, c: Compiled): Win {
  let lo = Infinity, hi = -Infinity;
  const take = (y: number) => {
    if (Number.isFinite(y) && Math.abs(y) < 1e12) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
  };
  for (const { fn, eval: F } of c.f.values()) {
    if (fn.hidden) continue;
    for (let i = 0; i <= 400; i++) take(F(w.xmin + ((w.xmax - w.xmin) * i) / 400));
  }
  for (const s of c.seq) s.points.forEach(([n, y]) => n >= w.xmin && n <= w.xmax && take(y));
  if (!Number.isFinite(lo)) return w;
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.05;
  return { ...w, ymin: lo - pad, ymax: hi + pad };
}

/** Make one unit the same length on both axes (keeps the centre). */
export function zoomSquare(w: Win, pxW: number, pxH: number): Win {
  const ux = (w.xmax - w.xmin) / pxW, uy = (w.ymax - w.ymin) / pxH;
  const u = Math.max(ux, uy);
  const cx = (w.xmin + w.xmax) / 2, cy = (w.ymin + w.ymax) / 2;
  return { ...w, xmin: cx - (u * pxW) / 2, xmax: cx + (u * pxW) / 2, ymin: cy - (u * pxH) / 2, ymax: cy + (u * pxH) / 2 };
}

/** Show the zeros and turning points of the visible functions. */
export function zoomZero(w: Win, c: Compiled): Win {
  const xs: number[] = [];
  for (const { fn, eval: F } of c.f.values()) {
    if (fn.hidden) continue;
    xs.push(...allZeros(F, -100, 100, 4000));
  }
  if (!xs.length) return zoomFit(w, c);
  let lo = Math.min(...xs), hi = Math.max(...xs);
  const pad = Math.max(1, (hi - lo) * 0.3);
  lo -= pad; hi += pad;
  return zoomFit({ ...w, xmin: lo, xmax: hi }, c);
}

/** Auto tick spacing: a 1, 2 or 5 step giving roughly 10–20 ticks. */
export function niceStep(range: number, target = 20): number {
  const raw = Math.abs(range) / target;
  if (!(raw > 0) || !Number.isFinite(raw)) return 1;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}

export function isFnKind(f: GraphFn, kind: "f"): f is GraphFn & { kind: "f" } {
  return f.kind === kind;
}

export { prettify };
