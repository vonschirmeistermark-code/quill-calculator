// Statistics for the Calculator's Stat Calculations: two-variable stats and
// every regression of the handheld's menu. Pure numbers in, named results out.
import { oneVar } from "../apps/lists/stats";

export type StatRow = [string, number | string];
export type RegResult = {
  title: string;
  /** The equation in x with full-precision coefficients, ready for Define f1(x)=… */
  eqn: string;
  /** The equation as shown, e.g. "m*x+b". */
  form: string;
  rows: StatRow[];
};

const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
const mean = (a: number[]) => sum(a) / a.length;

/** Repeat each value by its (whole number) frequency. */
export function expand(xs: number[], freq: number[] | number): number[] {
  if (typeof freq === "number") freq = xs.map(() => freq as number);
  if (freq.length !== xs.length) throw new Error("Dimension mismatch");
  const out: number[] = [];
  xs.forEach((x, i) => {
    const f = freq[i];
    if (!Number.isInteger(f) || f < 0) throw new Error("Frequencies must be whole numbers");
    for (let k = 0; k < f; k++) out.push(x);
  });
  return out;
}

export function expand2(xs: number[], ys: number[], freq: number[] | number): [number[], number[]] {
  if (xs.length !== ys.length) throw new Error("Dimension mismatch");
  return [expand(xs, freq), expand(ys, freq)];
}

export function oneVarRows(xs: number[]): StatRow[] {
  return [["Title", "One-Variable Statistics"], ...Object.entries(oneVar(xs))];
}

export function twoVarRows(xs: number[], ys: number[]): StatRow[] {
  const ox = oneVar(xs);
  const oy = oneVar(ys);
  const n = xs.length;
  const mx = mean(xs);
  const my = mean(ys);
  const ssxy = sum(xs.map((x, i) => (x - mx) * (ys[i] - my)));
  const r = ssxy / Math.sqrt(ox["SSX := Σ(x-x̄)²"] * oy["SSX := Σ(x-x̄)²"]);
  return [
    ["Title", "Two-Variable Statistics"],
    ["x̄", mx],
    ["Σx", ox["Σx"]],
    ["Σx²", ox["Σx²"]],
    ["sx := sn-1x", ox["sx := sn-1x"]],
    ["σx := σnx", ox["σx := σnx"]],
    ["n", n],
    ["ȳ", my],
    ["Σy", oy["Σx"]],
    ["Σy²", oy["Σx²"]],
    ["sy := sn-1y", oy["sx := sn-1x"]],
    ["σy := σny", oy["σx := σnx"]],
    ["Σxy", sum(xs.map((x, i) => x * ys[i]))],
    ["r", r],
    ["MinX", ox.MinX],
    ["Q1X", ox.Q1X],
    ["MedianX", ox.MedianX],
    ["Q3X", ox.Q3X],
    ["MaxX", ox.MaxX],
    ["MinY", oy.MinX],
    ["Q1Y", oy.Q1X],
    ["MedianY", oy.MedianX],
    ["Q3Y", oy.Q3X],
    ["MaxY", oy.MaxX],
    ["SSX := Σ(x-x̄)²", ox["SSX := Σ(x-x̄)²"]],
    ["SSY := Σ(y-ȳ)²", oy["SSX := Σ(x-x̄)²"]],
    ["SSXY := Σ(x-x̄)(y-ȳ)", ssxy],
  ];
}

// ---- helpers -------------------------------------------------------------

/** Least squares a + b·x; r is the correlation of the (possibly transformed) data. */
function line(xs: number[], ys: number[]) {
  const n = xs.length;
  if (n < 2) throw new Error("Need at least two points");
  const mx = mean(xs);
  const my = mean(ys);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  if (sxx === 0) throw new Error("Singular matrix (all x values are equal)");
  const b = sxy / sxx;
  return { a: my - b * mx, b, r: syy === 0 ? 1 : sxy / Math.sqrt(sxx * syy) };
}

/** Coefficient of determination of a fitted model on the original data. */
function rSquared(xs: number[], ys: number[], f: (x: number) => number) {
  const my = mean(ys);
  const sse = sum(xs.map((x, i) => (ys[i] - f(x)) ** 2));
  const sst = sum(ys.map((y) => (y - my) ** 2));
  return sst === 0 ? 1 : 1 - sse / sst;
}

/** Solve A·x = b by Gaussian elimination with partial pivoting. */
function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-300) throw new Error("Singular matrix");
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

/** Polynomial least squares; returns coefficients from the highest power down. */
function polyFit(xs: number[], ys: number[], deg: number): number[] {
  if (xs.length < deg + 1) throw new Error(`Need at least ${deg + 1} points`);
  const m = deg + 1;
  const A = Array.from({ length: m }, (_, i) => Array.from({ length: m }, (_, j) => sum(xs.map((x) => x ** (i + j)))));
  const b = Array.from({ length: m }, (_, i) => sum(xs.map((x, k) => ys[k] * x ** i)));
  return solve(A, b).reverse();
}

/** Levenberg–Marquardt least squares for y = f(p, x), starting from p0. */
function fit(xs: number[], ys: number[], f: (p: number[], x: number) => number, p0: number[], iters = 200): number[] {
  let p = p0.slice();
  const sse = (q: number[]) => sum(xs.map((x, i) => (ys[i] - f(q, x)) ** 2));
  let cur = sse(p);
  let lambda = 1e-3;
  for (let it = 0; it < iters; it++) {
    const m = p.length;
    const J = xs.map((x) =>
      p.map((v, k) => {
        const h = 1e-7 * Math.max(1, Math.abs(v));
        const q = p.slice();
        q[k] += h;
        return (f(q, x) - f(p, x)) / h;
      }),
    );
    const res = xs.map((x, i) => ys[i] - f(p, x));
    const JtJ = Array.from({ length: m }, (_, a) => Array.from({ length: m }, (_, b) => sum(J.map((row) => row[a] * row[b]))));
    const Jtr = Array.from({ length: m }, (_, a) => sum(J.map((row, i) => row[a] * res[i])));
    let improved = false;
    for (let tries = 0; tries < 20 && !improved; tries++) {
      const A = JtJ.map((row, a) => row.map((v, b) => (a === b ? v * (1 + lambda) + 1e-12 : v)));
      let step: number[];
      try {
        step = solve(A, Jtr);
      } catch {
        lambda *= 10;
        continue;
      }
      const q = p.map((v, k) => v + step[k]);
      const s = sse(q);
      if (Number.isFinite(s) && s < cur) {
        const done = Math.abs(cur - s) <= 1e-15 * Math.max(1, cur);
        p = q;
        cur = s;
        lambda = Math.max(lambda / 10, 1e-12);
        improved = true;
        if (done) return p;
      } else lambda *= 10;
    }
    if (!improved) break;
  }
  return p;
}

/** Best value of a single parameter on [lo, hi]: coarse grid, then golden-section search. */
function search(lo: number, hi: number, cost: (t: number) => number, grid = 400): number {
  let best = lo;
  let bc = Infinity;
  for (let k = 0; k <= grid; k++) {
    const t = lo + ((hi - lo) * k) / grid;
    const c = cost(t);
    if (c < bc) [best, bc] = [t, c];
  }
  let a = Math.max(lo, best - (hi - lo) / grid);
  let b = Math.min(hi, best + (hi - lo) / grid);
  const g = (Math.sqrt(5) - 1) / 2;
  for (let k = 0; k < 80; k++) {
    const c = b - g * (b - a);
    const d = a + g * (b - a);
    if (cost(c) < cost(d)) b = d;
    else a = c;
  }
  return (a + b) / 2;
}

const pos = (a: number[], what: string) => {
  if (a.some((v) => v <= 0)) throw new Error(`${what} values must be positive`);
};

// ---- the regressions -----------------------------------------------------

export type RegKind =
  | "LinRegMx"
  | "LinRegBx"
  | "MedMed"
  | "QuadReg"
  | "CubicReg"
  | "QuartReg"
  | "PowerReg"
  | "ExpReg"
  | "LnReg"
  | "SinReg"
  | "Logistic"
  | "LogisticD";

export const REG_TITLES: Record<RegKind, string> = {
  LinRegMx: "Linear Regression (mx+b)",
  LinRegBx: "Linear Regression (a+bx)",
  MedMed: "Median-Median Line",
  QuadReg: "Quadratic Regression",
  CubicReg: "Cubic Regression",
  QuartReg: "Quartic Regression",
  PowerReg: "Power Regression",
  ExpReg: "Exponential Regression",
  LnReg: "Logarithmic Regression",
  SinReg: "Sinusoidal Regression",
  Logistic: "Logistic Regression (d=0)",
  LogisticD: "Logistic Regression (d≠0)",
};

const num = (v: number) => (Number.isFinite(v) ? `(${v})` : "undef");

export function regress(kind: RegKind, xs: number[], ys: number[]): RegResult {
  if (xs.length !== ys.length) throw new Error("Dimension mismatch");
  const title = REG_TITLES[kind];
  const n = xs.length;
  const done = (form: string, eqn: string, coef: [string, number][], extra: StatRow[]): RegResult => ({
    title,
    form,
    eqn,
    rows: [["Title", title], ["RegEqn", form], ...coef, ...extra],
  });

  switch (kind) {
    case "LinRegMx":
    case "LinRegBx": {
      const { a, b, r } = line(xs, ys);
      const extra: StatRow[] = [["r²", r * r], ["r", r]];
      return kind === "LinRegMx"
        ? done("m*x+b", `${num(b)}*x+${num(a)}`, [["m", b], ["b", a]], extra)
        : done("a+b*x", `${num(a)}+${num(b)}*x`, [["a", a], ["b", b]], extra);
    }
    case "MedMed": {
      if (n < 3) throw new Error("Need at least three points");
      const pts = xs.map((x, i) => [x, ys[i]]).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
      const outer = n % 3 === 2 ? Math.ceil(n / 3) : Math.floor(n / 3);
      const groups = [pts.slice(0, outer), pts.slice(outer, n - outer), pts.slice(n - outer)];
      const med = (a: number[]) => {
        const s = [...a].sort((p, q) => p - q);
        const k = s.length;
        return k % 2 ? s[(k - 1) / 2] : (s[k / 2 - 1] + s[k / 2]) / 2;
      };
      const [[x1, y1], [x2, y2], [x3, y3]] = groups.map((g) => [med(g.map((p) => p[0])), med(g.map((p) => p[1]))]);
      if (x3 === x1) throw new Error("Singular matrix (all x values are equal)");
      const m = (y3 - y1) / (x3 - x1);
      const b = (y1 + y2 + y3 - m * (x1 + x2 + x3)) / 3;
      return done("m*x+b", `${num(m)}*x+${num(b)}`, [["m", m], ["b", b]], []);
    }
    case "QuadReg":
    case "CubicReg":
    case "QuartReg": {
      const deg = { QuadReg: 2, CubicReg: 3, QuartReg: 4 }[kind];
      const c = polyFit(xs, ys, deg);
      const names = ["a", "b", "c", "d", "e"].slice(0, deg + 1);
      const form = names.map((nm, i) => (deg - i === 0 ? nm : deg - i === 1 ? `${nm}*x` : `${nm}*x^${deg - i}`)).join("+");
      const eqn = c.map((v, i) => (deg - i === 0 ? num(v) : `${num(v)}*x^${deg - i}`)).join("+");
      const f = (x: number) => c.reduce((s, v) => s * x + v, 0);
      return done(form, eqn, names.map((nm, i) => [nm, c[i]]), [["R²", rSquared(xs, ys, f)]]);
    }
    case "PowerReg": {
      pos(xs, "x");
      pos(ys, "y");
      const { a, b, r } = line(xs.map(Math.log), ys.map(Math.log));
      const A = Math.exp(a);
      return done("a*x^b", `${num(A)}*x^${num(b)}`, [["a", A], ["b", b]], [["r²", r * r], ["r", r]]);
    }
    case "ExpReg": {
      pos(ys, "y");
      const { a, b, r } = line(xs, ys.map(Math.log));
      const A = Math.exp(a);
      const B = Math.exp(b);
      return done("a*b^x", `${num(A)}*${num(B)}^x`, [["a", A], ["b", B]], [["r²", r * r], ["r", r]]);
    }
    case "LnReg": {
      pos(xs, "x");
      const { a, b, r } = line(xs.map(Math.log), ys);
      return done("a+b*ln(x)", `${num(a)}+${num(b)}*ln(x)`, [["a", a], ["b", b]], [["r²", r * r], ["r", r]]);
    }
    case "SinReg": {
      if (n < 4) throw new Error("Need at least four points");
      const xmin = Math.min(...xs);
      const span = Math.max(...xs) - xmin;
      if (span === 0) throw new Error("Singular matrix (all x values are equal)");
      // for a fixed frequency b the rest is linear: y = p·sin(bx) + q·cos(bx) + d
      const linFor = (b: number) => {
        const A = [0, 1, 2].map((i) => [0, 1, 2].map((j) => sum(xs.map((x) => basis(x, b)[i] * basis(x, b)[j]))));
        const rhs = [0, 1, 2].map((i) => sum(xs.map((x, k) => basis(x, b)[i] * ys[k])));
        try {
          return solve(A, rhs);
        } catch {
          return null;
        }
      };
      const basis = (x: number, b: number) => [Math.sin(b * x), Math.cos(b * x), 1];
      const sseFor = (b: number) => {
        const c = linFor(b);
        if (!c) return Infinity;
        return sum(xs.map((x, k) => (ys[k] - (c[0] * Math.sin(b * x) + c[1] * Math.cos(b * x) + c[2])) ** 2));
      };
      // periods from about two sample gaps up to twice the data's span
      const sorted = [...new Set(xs)].sort((p, q) => p - q);
      const gap = sorted.length > 1 ? Math.min(...sorted.slice(1).map((v, i) => v - sorted[i])) : span;
      const b0 = search((2 * Math.PI) / (2 * span), Math.PI / Math.max(gap, span / 1000), sseFor, 2000);
      const c0 = linFor(b0) ?? [1, 0, mean(ys)];
      const a0 = Math.hypot(c0[0], c0[1]);
      const ph0 = Math.atan2(c0[1], c0[0]);
      let [a, b, c, d] = fit(xs, ys, (p, x) => p[0] * Math.sin(p[1] * x + p[2]) + p[3], [a0, b0, ph0, c0[2]]);
      if (a < 0) {
        a = -a;
        c += Math.PI;
      }
      if (b < 0) {
        b = -b;
        c = Math.PI - c;
      }
      c = ((c % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      if (c > Math.PI) c -= 2 * Math.PI;
      return done("a*sin(b*x+c)+d", `${num(a)}*sin(${num(b)}*x+${num(c)})+${num(d)}`, [["a", a], ["b", b], ["c", c], ["d", d]], []);
    }
    case "Logistic":
    case "LogisticD": {
      if (n < 3) throw new Error("Need at least three points");
      const ymax = Math.max(...ys);
      const ymin = Math.min(...ys);
      const range = ymax - ymin || 1;
      // first guess: for a fixed ceiling c, ln(c/y − 1) is a line in x
      const lin = (c: number, d: number) => {
        const pts = xs.map((x, i) => [x, c / (ys[i] - d) - 1]).filter(([, v]) => v > 0);
        if (pts.length < 2) return null;
        try {
          const L = line(pts.map((p) => p[0]), pts.map((p) => Math.log(p[1])));
          return { a: Math.exp(L.a), b: -L.b };
        } catch {
          return null;
        }
      };
      const model = (p: number[], x: number) => p[2] / (1 + p[0] * Math.exp(-p[1] * x)) + (p[3] ?? 0);
      const sseOf = (p: number[]) => sum(xs.map((x, i) => (ys[i] - model(p, x)) ** 2));
      const d0 = kind === "LogisticD" ? ymin - 0.05 * range : 0;
      const top = ymax - d0;
      if (top <= 0) throw new Error("Logistic regression needs positive y values");
      const cost = (c: number) => {
        const g = lin(c, d0);
        return g ? sseOf(kind === "LogisticD" ? [g.a, g.b, c, d0] : [g.a, g.b, c]) : Infinity;
      };
      const c0 = search(top * 1.0001, top * 5, cost, 400);
      const g0 = lin(c0, d0) ?? { a: 1, b: 1 };
      const p0 = kind === "LogisticD" ? [g0.a, g0.b, c0, d0] : [g0.a, g0.b, c0];
      const p = fit(xs, ys, model, p0, 500);
      const [a, b, c] = p;
      if (kind === "Logistic")
        return done("c/(1+a*e^(-b*x))", `${num(c)}/(1+${num(a)}*exp(-${num(b)}*x))`, [["a", a], ["b", b], ["c", c]], []);
      const d = p[3];
      return done("c/(1+a*e^(-b*x))+d", `${num(c)}/(1+${num(a)}*exp(-${num(b)}*x))+${num(d)}`, [["a", a], ["b", b], ["c", c], ["d", d]], []);
    }
  }
}
