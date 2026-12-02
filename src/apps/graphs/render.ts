// Draws a Graphs page onto a canvas: white plane, axes with end values,
// curves in their colours, shaded inequalities and integrals, placed
// results and the active tool (trace point, bounds, zoom box).

import { fmt, fmtPoint } from "./format";
import type { Fn1 } from "./expr";
import {
  type Compiled,
  computePlaced,
  fnId,
  type GraphFn,
  type GraphsState,
  niceStep,
  prettify,
  type Win,
} from "./model";

export type Frame = { W: number; H: number; win: Win };

export const X = (f: Frame, x: number) => ((x - f.win.xmin) / (f.win.xmax - f.win.xmin)) * f.W;
export const Y = (f: Frame, y: number) => f.H - ((y - f.win.ymin) / (f.win.ymax - f.win.ymin)) * f.H;
export const toX = (f: Frame, px: number) => f.win.xmin + (px / f.W) * (f.win.xmax - f.win.xmin);
export const toY = (f: Frame, py: number) => f.win.ymin + ((f.H - py) / f.H) * (f.win.ymax - f.win.ymin);

const FONT = '12px "Helvetica Neue", Helvetica, Arial, sans-serif';
const SMALL = '10px "Helvetica Neue", Helvetica, Arial, sans-serif';
const clampPx = (v: number) => Math.max(-1e4, Math.min(1e4, v));

/** Split y=f(x) into drawable runs, breaking at gaps and vertical asymptotes. */
export function sampleFn(F: Fn1, fr: Frame, perPx = 2): [number, number][][] {
  const runs: [number, number][][] = [];
  let run: [number, number][] = [];
  const n = Math.ceil(fr.W * perPx);
  let prevX = NaN, prevY = NaN;
  for (let i = 0; i <= n; i++) {
    const px = (i / n) * fr.W;
    const x = toX(fr, px);
    const y = F(x);
    if (!Number.isFinite(y)) {
      if (run.length > 1) runs.push(run);
      run = [];
      prevX = NaN;
      continue;
    }
    const py = Y(fr, y);
    if (run.length && Math.abs(py - prevY) > fr.H) {
      // big jump: asymptote if the midpoint isn't between the two values
      const xm = (prevX + x) / 2, ym = F(xm);
      const pm = Number.isFinite(ym) ? Y(fr, ym) : NaN;
      const between = Number.isFinite(pm) && (pm - prevY) * (pm - py) <= 0;
      if (!between) {
        if (run.length > 1) runs.push(run);
        run = [];
      }
    }
    run.push([px, clampPx(py)]);
    prevX = x;
    prevY = py;
  }
  if (run.length > 1) runs.push(run);
  return runs;
}

function strokeRuns(ctx: CanvasRenderingContext2D, runs: [number, number][][]) {
  ctx.beginPath();
  for (const r of runs) {
    ctx.moveTo(r[0][0], r[0][1]);
    for (let i = 1; i < r.length; i++) ctx.lineTo(r[i][0], r[i][1]);
  }
  ctx.stroke();
}

function alpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Fill between two functions of x over [a, b] (in x units). */
function fillBetween(ctx: CanvasRenderingContext2D, fr: Frame, F: Fn1, G: Fn1, a: number, b: number, color: string) {
  const pa = Math.max(0, X(fr, Math.min(a, b))), pb = Math.min(fr.W, X(fr, Math.max(a, b)));
  ctx.fillStyle = color;
  for (let px = Math.floor(pa); px < pb; px++) {
    const x0 = toX(fr, Math.max(px, pa)), x1 = toX(fr, Math.min(px + 1, pb));
    const xm = (x0 + x1) / 2;
    const y1 = F(xm), y2 = G(xm);
    if (!Number.isFinite(y1) || !Number.isFinite(y2)) continue;
    const p1 = clampPx(Y(fr, y1)), p2 = clampPx(Y(fr, y2));
    ctx.fillRect(Math.max(px, pa), Math.min(p1, p2), Math.min(px + 1, pb) - Math.max(px, pa), Math.abs(p1 - p2));
  }
}

function label(ctx: CanvasRenderingContext2D, fr: Frame, text: string, px: number, py: number, color: string, font = FONT, bg = true) {
  ctx.font = font;
  const w = ctx.measureText(text).width;
  const h = font === SMALL ? 11 : 13;
  let x = px, y = py;
  if (x + w > fr.W - 2) x = fr.W - 2 - w;
  if (x < 2) x = 2;
  if (y - h < 2) y = h + 2;
  if (y > fr.H - 3) y = fr.H - 3;
  if (bg) {
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.fillRect(x - 1, y - h + 1, w + 2, h + 1);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function dot(ctx: CanvasRenderingContext2D, px: number, py: number, color: string, r = 3, hollow = false) {
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  if (hollow) {
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else {
    ctx.fillStyle = color;
    ctx.fill();
  }
}

const endFmt = (v: number) => {
  const s = (Math.round(v * 100) / 100).toFixed(2).replace(/\.?0+$/, "");
  return (s === "-0" ? "0" : s).replace("-", "−");
};

function drawAxes(ctx: CanvasRenderingContext2D, fr: Frame, s: GraphsState) {
  const { win } = fr;
  const xs = win.xscl ?? niceStep(win.xmax - win.xmin);
  const ys = win.yscl ?? niceStep(win.ymax - win.ymin, 14);
  const ox = X(fr, 0), oy = Y(fr, 0);

  if (s.settings.grid !== "none") {
    ctx.fillStyle = "#b8bcc6";
    ctx.strokeStyle = "#e3e6ec";
    ctx.lineWidth = 1;
    const x0 = Math.ceil(win.xmin / xs), x1 = Math.floor(win.xmax / xs);
    const y0 = Math.ceil(win.ymin / ys), y1 = Math.floor(win.ymax / ys);
    if ((x1 - x0) * (y1 - y0) < 20000) {
      if (s.settings.grid === "line") {
        ctx.beginPath();
        for (let i = x0; i <= x1; i++) { const p = Math.round(X(fr, i * xs)) + 0.5; ctx.moveTo(p, 0); ctx.lineTo(p, fr.H); }
        for (let j = y0; j <= y1; j++) { const p = Math.round(Y(fr, j * ys)) + 0.5; ctx.moveTo(0, p); ctx.lineTo(fr.W, p); }
        ctx.stroke();
      } else {
        for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) ctx.fillRect(Math.round(X(fr, i * xs)), Math.round(Y(fr, j * ys)), 1, 1);
      }
    }
  }
  if (!s.settings.axes) return;

  ctx.strokeStyle = "#202020";
  ctx.fillStyle = "#202020";
  ctx.lineWidth = 1;
  const showX = oy >= 0 && oy <= fr.H, showY = ox >= 0 && ox <= fr.W;
  const ay = Math.round(oy) + 0.5, ax = Math.round(ox) + 0.5;
  ctx.beginPath();
  if (showX) {
    ctx.moveTo(0, ay); ctx.lineTo(fr.W, ay);
    const t0 = Math.ceil(win.xmin / xs), t1 = Math.floor(win.xmax / xs);
    if (t1 - t0 < 400)
      for (let i = t0; i <= t1; i++) { if (i === 0) continue; const p = Math.round(X(fr, i * xs)) + 0.5; ctx.moveTo(p, ay - 3); ctx.lineTo(p, ay + 3); }
  }
  if (showY) {
    ctx.moveTo(ax, 0); ctx.lineTo(ax, fr.H);
    const t0 = Math.ceil(win.ymin / ys), t1 = Math.floor(win.ymax / ys);
    if (t1 - t0 < 400)
      for (let j = t0; j <= t1; j++) { if (j === 0) continue; const p = Math.round(Y(fr, j * ys)) + 0.5; ctx.moveTo(ax - 3, p); ctx.lineTo(ax + 3, p); }
  }
  ctx.stroke();

  // arrow heads and axis names
  ctx.font = 'italic 11px "Helvetica Neue", Helvetica, Arial, sans-serif';
  if (showX) {
    ctx.beginPath(); ctx.moveTo(fr.W, ay); ctx.lineTo(fr.W - 6, ay - 3); ctx.lineTo(fr.W - 6, ay + 3); ctx.fill();
    ctx.fillText("x", fr.W - 9, ay - 6);
    // first tick value, like the handheld's "1"
    const p = X(fr, xs);
    if (p > ox + 8 && p < fr.W - 30) { ctx.font = SMALL; ctx.fillText(endFmt(xs), p - 3, ay + 13); }
  }
  if (showY) {
    ctx.beginPath(); ctx.moveTo(ax, 0); ctx.lineTo(ax - 3, 6); ctx.lineTo(ax + 3, 6); ctx.fill();
    ctx.font = 'italic 11px "Helvetica Neue", Helvetica, Arial, sans-serif';
    ctx.fillText("y", ax + 5, 10);
    const p = Y(fr, ys);
    if (p < oy - 8 && p > 30) { ctx.font = SMALL; ctx.fillText(endFmt(ys), ax - 4 - ctx.measureText(endFmt(ys)).width, p + 4); }
  }

  if (s.settings.endValues) {
    ctx.font = SMALL;
    ctx.fillStyle = "#202020";
    const yAt = showX ? Math.min(fr.H - 3, Math.max(22, ay + 12)) : fr.H - 26;
    ctx.fillText(endFmt(win.xmin), 2, yAt);
    const xr = endFmt(win.xmax);
    ctx.fillText(xr, fr.W - ctx.measureText(xr).width - 2, yAt);
    const xAt = showY ? Math.min(fr.W - 40, Math.max(2, ax - 4 - ctx.measureText(endFmt(win.ymax)).width)) : 2;
    ctx.fillText(endFmt(win.ymax), xAt, 10);
    const yb = endFmt(win.ymin);
    const xb = showY ? Math.min(fr.W - 40, Math.max(2, ax - 4 - ctx.measureText(yb).width)) : 2;
    ctx.fillText(yb, xb, fr.H - 26);
  }
}

export function fnLabel(f: GraphFn): string[] {
  switch (f.kind) {
    case "f":
      return [f.rel === "=" ? `f${f.n}(x)=${prettify(f.expr)}` : `y${{ ">": ">", "<": "<", ">=": "≥", "<=": "≤" }[f.rel]}${prettify(f.expr)}`];
    case "par":
      return [`x${f.n}(t)=${prettify(f.x)}`, `y${f.n}(t)=${prettify(f.y)}`];
    case "pol":
      return [`r${f.n}(θ)=${prettify(f.expr)}`];
    case "seq":
      return [`u${f.n}(n)=${prettify(f.expr)}`];
  }
}

export type DrawOpts = { highlight?: string | null; editing?: string | null };

export function draw(ctx: CanvasRenderingContext2D, fr: Frame, s: GraphsState, c: Compiled, opts: DrawOpts = {}) {
  ctx.clearRect(0, 0, fr.W, fr.H);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, fr.W, fr.H);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const top = fr.win.ymax + (fr.win.ymax - fr.win.ymin), bottom = fr.win.ymin - (fr.win.ymax - fr.win.ymin);

  // inequality shading underneath everything
  for (const { fn, eval: F } of c.f.values()) {
    if (fn.hidden || fn.rel === "=") continue;
    const above = fn.rel === ">" || fn.rel === ">=";
    fillBetween(ctx, fr, F, above ? () => top : () => bottom, fr.win.xmin, fr.win.xmax, alpha(fn.color, 0.16));
  }

  // integrals and bounded areas
  const results = s.placed.map((p) => ({ p, r: computePlaced(c, p) }));
  for (const { p, r } of results) {
    if (p.kind !== "integral" && p.kind !== "area") continue;
    const F = c.f.get(p.f)?.eval;
    if (!F || !r.ok) continue;
    const G = p.kind === "area" && p.g ? c.f.get(p.g)?.eval : () => 0;
    if (!G) continue;
    fillBetween(ctx, fr, F, G, p.a, p.b, alpha(c.f.get(p.f)!.fn.color, 0.3));
  }

  // live range while choosing the upper bound
  const t = s.tool;
  if (t?.kind === "analyse" && t.step === "upper" && t.lower !== null && t.f) {
    const F = c.f.get(t.f)?.eval;
    const col = c.f.get(t.f)?.fn.color ?? "#888";
    if (F && (t.what === "integral" || t.what === "area")) {
      const G = t.what === "area" && t.g ? c.f.get(t.g)?.eval ?? (() => 0) : () => 0;
      fillBetween(ctx, fr, F, G, t.lower, t.x, alpha(col, 0.3));
    } else {
      ctx.fillStyle = "rgba(120,130,150,0.14)";
      const a = X(fr, Math.min(t.lower, t.x)), b = X(fr, Math.max(t.lower, t.x));
      ctx.fillRect(a, 0, b - a, fr.H);
    }
  }

  drawAxes(ctx, fr, s);

  // curves
  for (const { fn, eval: F } of c.f.values()) {
    if (fn.hidden) continue;
    const id = fnId(fn);
    ctx.strokeStyle = fn.color;
    ctx.lineWidth = opts.highlight === id ? 3.2 : 1.6;
    ctx.setLineDash(fn.rel === ">" || fn.rel === "<" ? [5, 4] : []);
    strokeRuns(ctx, sampleFn(F, fr));
  }
  ctx.setLineDash([]);
  for (const p of c.par) {
    if (p.fn.hidden || !(p.tstep > 0)) continue;
    ctx.strokeStyle = p.fn.color;
    ctx.lineWidth = opts.highlight === fnId(p.fn) ? 3.2 : 1.6;
    // finer than tstep so curves look smooth; tstep still sets trace steps
    const steps = Math.min(20000, Math.max(200, Math.ceil(((p.tmax - p.tmin) / p.tstep) * 8)));
    const run: [number, number][] = [];
    const runs: [number, number][][] = [];
    for (let i = 0; i <= steps; i++) {
      const tt = p.tmin + ((p.tmax - p.tmin) * i) / steps;
      const x = p.x(tt), y = p.y(tt);
      if (Number.isFinite(x) && Number.isFinite(y)) run.push([clampPx(X(fr, x)), clampPx(Y(fr, y))]);
      else if (run.length) { runs.push(run.splice(0)); }
    }
    if (run.length) runs.push(run);
    strokeRuns(ctx, runs.filter((r) => r.length > 1));
  }
  for (const p of c.pol) {
    if (p.fn.hidden || !(p.tstep > 0)) continue;
    ctx.strokeStyle = p.fn.color;
    ctx.lineWidth = opts.highlight === fnId(p.fn) ? 3.2 : 1.6;
    const steps = Math.min(20000, Math.max(300, Math.ceil(((p.tmax - p.tmin) / p.tstep) * 8)));
    const run: [number, number][] = [];
    const runs: [number, number][][] = [];
    for (let i = 0; i <= steps; i++) {
      const th = p.tmin + ((p.tmax - p.tmin) * i) / steps;
      const r = p.r(th);
      if (Number.isFinite(r)) run.push([clampPx(X(fr, r * Math.cos(th))), clampPx(Y(fr, r * Math.sin(th)))]);
      else if (run.length) runs.push(run.splice(0));
    }
    if (run.length) runs.push(run);
    strokeRuns(ctx, runs.filter((r) => r.length > 1));
  }
  for (const q of c.seq) {
    if (q.fn.hidden) continue;
    for (const [n, y] of q.points) {
      if (!Number.isFinite(y)) continue;
      const px = X(fr, n), py = Y(fr, y);
      if (px < -4 || px > fr.W + 4 || py < -4 || py > fr.H + 4) continue;
      dot(ctx, px, py, q.fn.color, opts.highlight === fnId(q.fn) ? 3 : 2);
    }
  }

  // function labels, placed on the curve towards the right
  if (s.settings.labels) {
    const used: number[] = [];
    const place = (py: number) => {
      let y = py;
      for (let k = 0; k < 8 && used.some((u) => Math.abs(u - y) < 14); k++) y += 14;
      used.push(y);
      return y;
    };
    for (const { fn, eval: F } of c.f.values()) {
      if (fn.hidden || fnId(fn) === opts.editing) continue;
      let pos: [number, number] | null = null;
      for (let px = fr.W * 0.55; px > fr.W * 0.08; px -= 3) {
        const py = Y(fr, F(toX(fr, px)));
        if (Number.isFinite(py) && py > fr.H * 0.12 && py < fr.H * 0.8) { pos = [px, py]; break; }
      }
      if (!pos) continue;
      label(ctx, fr, fnLabel(fn)[0], pos[0] + 6, place(pos[1] - 6), fn.color, FONT, false);
    }
    for (const p of c.par) {
      if (p.fn.hidden) continue;
      const tm = p.tmin + (p.tmax - p.tmin) * 0.3;
      const px = X(fr, p.x(tm)), py = Y(fr, p.y(tm));
      if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
      const [l1, l2] = fnLabel(p.fn);
      const y = place(py - 6);
      label(ctx, fr, l1, px + 6, y, p.fn.color, FONT, false);
      label(ctx, fr, l2, px + 6, y + 14, p.fn.color, FONT, false);
      used.push(y + 14);
    }
    for (const p of c.pol) {
      if (p.fn.hidden) continue;
      const th = p.tmin + (p.tmax - p.tmin) * 0.12;
      const r = p.r(th);
      const px = X(fr, r * Math.cos(th)), py = Y(fr, r * Math.sin(th));
      if (Number.isFinite(px) && Number.isFinite(py)) label(ctx, fr, fnLabel(p.fn)[0], px + 6, place(py - 6), p.fn.color, FONT, false);
    }
    for (const q of c.seq) {
      if (q.fn.hidden) continue;
      const pt = q.points.find(([n, y]) => X(fr, n) > fr.W * 0.4 && Number.isFinite(y) && Y(fr, y) > 10 && Y(fr, y) < fr.H - 30);
      if (pt) label(ctx, fr, fnLabel(q.fn)[0], X(fr, pt[0]) + 6, place(Y(fr, pt[1]) - 6), q.fn.color, FONT, false);
    }
  }

  // placed results
  const d = s.settings.digits;
  for (const { p, r } of results) {
    if (!r.ok) continue;
    const col = c.f.get(p.f)?.fn.color ?? "#222";
    if (p.kind === "integral" || p.kind === "area") {
      const F = c.f.get(p.f)!.eval;
      const midY = p.kind === "integral" ? F(r.x) / 2 : 0;
      const text = p.kind === "integral" ? `∫ f${p.f.slice(1)}(x)dx=${fmt(r.value!, d)}` : `Area=${fmt(r.value!, d)}`;
      ctx.font = FONT;
      const w = ctx.measureText(text).width;
      const py = p.kind === "integral" ? Y(fr, midY) : (Y(fr, F(r.x)) + Y(fr, p.g ? c.f.get(p.g)!.eval(r.x) : 0)) / 2;
      label(ctx, fr, text, X(fr, r.x) - w / 2, py + 4, "#111");
      for (const b of [p.a, p.b]) dot(ctx, X(fr, b), Y(fr, F(b)), col, 2.5);
      continue;
    }
    const px = X(fr, r.x), py = Y(fr, r.y);
    dot(ctx, px, py, "#111", 3);
    const text = p.kind === "dydx" ? `dy/dx=${fmt(r.value!, d)}` : fmtPoint(r.x, r.y, d);
    const below = p.kind === "min" || p.kind === "zero";
    label(ctx, fr, text, px + 5, below ? py + 15 : py - 6, "#111");
  }

  // the active tool
  if (t?.kind === "trace") drawTrace(ctx, fr, s, c);
  if (t?.kind === "analyse") drawAnalyse(ctx, fr, s, c);
  if (t?.kind === "zoombox") {
    ctx.strokeStyle = "#1d4fa3";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    if (t.corner) {
      const a = X(fr, t.corner[0]), b = Y(fr, t.corner[1]);
      ctx.strokeRect(Math.min(a, X(fr, t.x)), Math.min(b, Y(fr, t.y)), Math.abs(X(fr, t.x) - a), Math.abs(Y(fr, t.y) - b));
    }
    ctx.setLineDash([]);
    cross(ctx, X(fr, t.x), Y(fr, t.y));
    prompt(ctx, t.corner ? "opposite corner?" : "first corner?");
  }
}

function cross(ctx: CanvasRenderingContext2D, px: number, py: number) {
  ctx.strokeStyle = "#111";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(px - 6, py); ctx.lineTo(px + 6, py);
  ctx.moveTo(px, py - 6); ctx.lineTo(px, py + 6);
  ctx.stroke();
}

/** The handheld's top-left tool prompt: "lower bound?", "graph?" … */
function prompt(ctx: CanvasRenderingContext2D, text: string) {
  ctx.font = FONT;
  const w = ctx.measureText(text).width;
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.fillRect(2, 2, w + 26, 17);
  ctx.strokeStyle = "#6e86ad";
  ctx.lineWidth = 1;
  ctx.strokeRect(2.5, 2.5, w + 25, 16);
  // small tool glyph: a curve with a point
  ctx.strokeStyle = "#1d4fa3";
  ctx.beginPath();
  ctx.moveTo(6, 15); ctx.quadraticCurveTo(12, 0, 19, 15);
  ctx.stroke();
  ctx.fillStyle = "#111";
  ctx.fillText(text, 23, 15);
}

function drawTrace(ctx: CanvasRenderingContext2D, fr: Frame, s: GraphsState, c: Compiled) {
  const t = s.tool;
  if (t?.kind !== "trace") return;
  const d = s.settings.digits;
  const pts: { x: number; y: number; color: string }[] = [];
  const ids = t.all ? [...c.f.keys()].filter((k) => !c.f.get(k)!.fn.hidden) : [t.f];
  for (const id of ids) {
    const f = c.f.get(id);
    if (f) { pts.push({ x: t.x, y: f.eval(t.x), color: f.fn.color }); continue; }
    const p = c.par.find((q) => fnId(q.fn) === id);
    if (p) { pts.push({ x: p.x(t.x), y: p.y(t.x), color: p.fn.color }); continue; }
    const r = c.pol.find((q) => fnId(q.fn) === id);
    if (r) { const rr = r.r(t.x); pts.push({ x: rr * Math.cos(t.x), y: rr * Math.sin(t.x), color: r.fn.color }); continue; }
    const q = c.seq.find((q) => fnId(q.fn) === id);
    if (q) { const pt = q.points.find(([n]) => n === t.x); pts.push({ x: t.x, y: pt ? pt[1] : NaN, color: q.fn.color }); }
  }
  let k = 0;
  for (const p of pts) {
    const ok = Number.isFinite(p.x) && Number.isFinite(p.y);
    const px = ok ? X(fr, p.x) : X(fr, t.x);
    const py = ok ? Y(fr, p.y) : fr.H / 2;
    if (ok) {
      dot(ctx, px, py, p.color, 4, true);
    }
    const text = ok ? fmtPoint(p.x, p.y, d) : "undef";
    label(ctx, fr, text, px + 7, py - 7 + k * 14, "#111");
    k++;
  }
  if (t.poi && pts[0]) {
    const p = pts[0];
    label(ctx, fr, t.poi, X(fr, p.x) + 7, Y(fr, p.y) + 18, "#1d4fa3", SMALL);
  }
  const id = t.f;
  const name = c.f.has(id) ? `f${id.slice(1)}` : id.replace(/^par/, "x").replace(/^pol/, "r").replace(/^seq/, "u");
  const param = c.par.some((q) => fnId(q.fn) === id) ? `t=${fmt(t.x, d)}` : c.pol.some((q) => fnId(q.fn) === id) ? `θ=${fmt(t.x, d)}` : "";
  prompt(ctx, (t.all ? "Trace All" : `Trace ${name}`) + (param ? "  " + param : "") + (s.typed !== null ? `   x: ${s.typed}▏` : ""));
}

const PROMPTS: Record<string, string> = {
  graph: "graph?",
  graph2: "second graph?",
  lower: "lower bound?",
  upper: "upper bound?",
  point: "point?",
};

function drawAnalyse(ctx: CanvasRenderingContext2D, fr: Frame, s: GraphsState, c: Compiled) {
  const t = s.tool;
  if (t?.kind !== "analyse") return;
  const d = s.settings.digits;
  const F = t.f ? c.f.get(t.f)?.eval : undefined;
  const vline = (x: number, solid: boolean) => {
    const px = Math.round(X(fr, x)) + 0.5;
    ctx.strokeStyle = solid ? "#333" : "#555";
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 3]);
    ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, fr.H); ctx.stroke();
    ctx.setLineDash([]);
  };
  if (t.lower !== null) vline(t.lower, true);
  if (t.step === "lower" || t.step === "upper" || t.step === "point") {
    vline(t.x, false);
    if (F) {
      const y = F(t.x);
      if (Number.isFinite(y)) {
        const px = X(fr, t.x), py = Y(fr, y);
        dot(ctx, px, py, c.f.get(t.f!)!.fn.color, 4, true);
        let text = fmtPoint(t.x, y, d);
        if (t.what === "dydx") {
          // live slope while choosing the point
          const h = 1e-5 * Math.max(1, Math.abs(t.x));
          text = `dy/dx=${fmt((F(t.x + h) - F(t.x - h)) / (2 * h), d)}`;
        }
        label(ctx, fr, text, px + 7, py - 7, "#111");
      }
    }
  }
  const what = { zero: "Zero", min: "Minimum", max: "Maximum", inter: "Intersection", dydx: "dy/dx", integral: "Integral", area: "Bounded Area", inflection: "Inflection" }[t.what];
  let p = PROMPTS[t.step];
  if (t.what === "area" && t.step === "graph2") p = "second graph or x-axis?";
  prompt(ctx, `${what}: ${p}` + (s.typed !== null ? `   x: ${s.typed}▏` : ""));
}
