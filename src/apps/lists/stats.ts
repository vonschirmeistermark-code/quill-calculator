// Plain statistics used by Lists & Spreadsheet and Data & Statistics.

export const nums = (cells: string[]) =>
  cells.map((c) => Number(c)).filter((v) => c_isNum(v));
const c_isNum = (v: number) => Number.isFinite(v);

function quartiles(sorted: number[]) {
  // the handheld's method: median of each half, excluding the median for odd n
  const med = (a: number[]) => (a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2);
  const n = sorted.length;
  const lower = sorted.slice(0, Math.floor(n / 2));
  const upper = sorted.slice(Math.ceil(n / 2));
  return { q1: lower.length ? med(lower) : sorted[0], median: med(sorted), q3: upper.length ? med(upper) : sorted[n - 1] };
}

export type OneVar = Record<string, number>;

export function oneVar(xs: number[]): OneVar {
  const n = xs.length;
  if (!n) throw new Error("Empty list");
  const sum = xs.reduce((a, b) => a + b, 0);
  const sum2 = xs.reduce((a, b) => a + b * b, 0);
  const mean = sum / n;
  const ss = xs.reduce((a, b) => a + (b - mean) ** 2, 0);
  const sorted = [...xs].sort((a, b) => a - b);
  const { q1, median, q3 } = quartiles(sorted);
  return {
    "x̄": mean,
    "Σx": sum,
    "Σx²": sum2,
    "sx := sn-1x": n > 1 ? Math.sqrt(ss / (n - 1)) : NaN,
    "σx := σnx": Math.sqrt(ss / n),
    n,
    MinX: sorted[0],
    Q1X: q1,
    MedianX: median,
    Q3X: q3,
    MaxX: sorted[n - 1],
    "SSX := Σ(x-x̄)²": ss,
  };
}

export function linReg(xs: number[], ys: number[]) {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) throw new Error("Need at least two points");
  const x = xs.slice(0, n);
  const y = ys.slice(0, n);
  const mx = x.reduce((a, b) => a + b, 0) / n;
  const my = y.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  const m = sxy / sxx;
  const b = my - m * mx;
  const r = sxy / Math.sqrt(sxx * syy);
  return { m, b, r, r2: r * r, n };
}

/** Show a number to 6 significant digits, like Float 6. */
export function fmt6(v: number): string {
  if (!Number.isFinite(v)) return "undef";
  if (Number.isInteger(v) && Math.abs(v) < 1e12) return String(v);
  const s = Number(v.toPrecision(6)).toString();
  return s.replace(/e\+?/, "ᴇ");
}
