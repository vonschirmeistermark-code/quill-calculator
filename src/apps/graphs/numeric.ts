// Numerical analysis used by Analyse Graph: zeros, extrema, intersections,
// derivatives, integrals and inflection points. All work on plain JS
// functions so they are fast enough to run while the user drags a bound.

import type { Fn1 } from './expr';

const ok = (v: number) => Number.isFinite(v);

/** Brent's method for a root in [a, b] where f(a), f(b) have opposite signs. */
export function brentRoot(f: Fn1, a: number, b: number, tol = 1e-14, maxIter = 200): number {
  let fa = f(a), fb = f(b);
  if (fa === 0) return a;
  if (fb === 0) return b;
  if (fa * fb > 0) return NaN;
  let c = a, fc = fa, d = b - a, e = d;
  for (let i = 0; i < maxIter; i++) {
    if (fb * fc > 0) { c = a; fc = fa; d = b - a; e = d; }
    if (Math.abs(fc) < Math.abs(fb)) { a = b; b = c; c = a; fa = fb; fb = fc; fc = fa; }
    const tol1 = 2 * Number.EPSILON * Math.abs(b) + tol / 2;
    const xm = (c - b) / 2;
    if (Math.abs(xm) <= tol1 || fb === 0) return b;
    if (Math.abs(e) >= tol1 && Math.abs(fa) > Math.abs(fb)) {
      const s = fb / fa;
      let p, q;
      if (a === c) { p = 2 * xm * s; q = 1 - s; }
      else {
        const qq = fa / fc, r = fb / fc;
        p = s * (2 * xm * qq * (qq - r) - (b - a) * (r - 1));
        q = (qq - 1) * (r - 1) * (s - 1);
      }
      if (p > 0) q = -q; else p = -p;
      if (2 * p < Math.min(3 * xm * q - Math.abs(tol1 * q), Math.abs(e * q))) { e = d; d = p / q; }
      else { d = xm; e = d; }
    } else { d = xm; e = d; }
    a = b; fa = fb;
    b += Math.abs(d) > tol1 ? d : (xm > 0 ? tol1 : -tol1);
    fb = f(b);
    if (!ok(fb)) return NaN;
  }
  return b;
}

/** Brent's minimiser (golden section + parabolic) on [a, b]. */
export function brentMin(f: Fn1, a: number, b: number, tol = 1e-12, maxIter = 300): number {
  const g = 0.3819660112501051;
  let x = a + g * (b - a), w = x, v = x;
  let fx = f(x), fw = fx, fv = fx;
  let d = 0, e = 0;
  for (let i = 0; i < maxIter; i++) {
    const m = (a + b) / 2;
    const tol1 = tol * Math.abs(x) + 1e-15, tol2 = 2 * tol1;
    if (Math.abs(x - m) <= tol2 - (b - a) / 2) break;
    let useGolden = true;
    if (Math.abs(e) > tol1) {
      let r = (x - w) * (fx - fv), q = (x - v) * (fx - fw), p = (x - v) * q - (x - w) * r;
      q = 2 * (q - r);
      if (q > 0) p = -p; else q = -q;
      const etemp = e;
      e = d;
      if (Math.abs(p) < Math.abs(0.5 * q * etemp) && p > q * (a - x) && p < q * (b - x)) {
        d = p / q;
        const u = x + d;
        if (u - a < tol2 || b - u < tol2) d = x < m ? tol1 : -tol1;
        useGolden = false;
      }
    }
    if (useGolden) { e = (x < m ? b : a) - x; d = g * e; }
    const u = Math.abs(d) >= tol1 ? x + d : x + (d > 0 ? tol1 : -tol1);
    let fu = f(u);
    if (!ok(fu)) fu = Infinity;
    if (fu <= fx) {
      if (u < x) b = x; else a = x;
      v = w; fv = fw; w = x; fw = fx; x = u; fx = fu;
    } else {
      if (u < x) a = u; else b = u;
      if (fu <= fw || w === x) { v = w; fv = fw; w = u; fw = fu; }
      else if (fu <= fv || v === x || v === w) { v = u; fv = fu; }
    }
  }
  return x;
}

function order(a: number, b: number): [number, number] { return a <= b ? [a, b] : [b, a]; }

/** Clean tiny floating-point noise: 1.9999999999997 → 2, 3e-16 → 0. */
export function tidy(v: number, scale = 1): number {
  if (!ok(v)) return v;
  if (Math.abs(v) < 1e-11 * Math.max(1, scale)) return 0;
  const r = Math.round(v);
  if (Math.abs(v - r) < 1e-9 * Math.max(1, Math.abs(v))) return r;
  return v;
}

const SAMPLES = 400;

/** A zero of f in [a, b]: sign changes first (nearest the middle), then touching zeros. */
export function findZero(f: Fn1, a0: number, b0: number): number {
  const [a, b] = order(a0, b0);
  const h = (b - a) / SAMPLES;
  const roots: number[] = [];
  let px = a, py = f(a);
  if (py === 0) roots.push(a);
  for (let i = 1; i <= SAMPLES; i++) {
    const x = a + i * h, y = f(x);
    if (y === 0) roots.push(x);
    else if (ok(py) && ok(y) && py * y < 0) {
      const r = brentRoot(f, px, x);
      // reject sign changes across asymptotes (e.g. 1/x at 0)
      if (ok(r) && Math.abs(f(r)) < 1e-6 * (1 + Math.abs(py) + Math.abs(y))) roots.push(r);
    }
    px = x; py = y;
  }
  if (!roots.length) {
    // touching zero (double root like (x-2)²): minimise |f| and accept if ≈ 0
    for (let i = 0; i < SAMPLES; i++) {
      const x0 = a + i * h, x1 = x0 + h;
      const m = brentMin(x => Math.abs(f(x)), x0 - h, x1 + h);
      if (m >= a && m <= b && Math.abs(f(m)) < 1e-9) roots.push(m);
    }
  }
  if (!roots.length) return NaN;
  roots.sort((p, q) => p - q);
  return tidy(roots[0]);
}

/** All zeros in [a, b] (used for points of interest while tracing). */
export function allZeros(f: Fn1, a: number, b: number, n = 300): number[] {
  const h = (b - a) / n;
  const out: number[] = [];
  let px = a, py = f(a);
  for (let i = 1; i <= n; i++) {
    const x = a + i * h, y = f(x);
    if (ok(py) && ok(y)) {
      if (py === 0) out.push(px);
      else if (py * y < 0) {
        const r = brentRoot(f, px, x);
        if (ok(r) && Math.abs(f(r)) < 1e-6 * (1 + Math.abs(py) + Math.abs(y))) out.push(tidy(r));
      }
    }
    px = x; py = y;
  }
  return out;
}

/** Local extremum of f in [a, b]. kind 'min' or 'max'. Returns x. */
export function findExtremum(f: Fn1, a0: number, b0: number, kind: 'min' | 'max'): number {
  const [a, b] = order(a0, b0);
  const s = kind === 'min' ? 1 : -1;
  const g: Fn1 = x => { const y = f(x); return ok(y) ? s * y : Infinity; };
  const h = (b - a) / SAMPLES;
  let best = a, bestY = g(a);
  for (let i = 1; i <= SAMPLES; i++) {
    const x = a + i * h, y = g(x);
    if (y < bestY) { best = x; bestY = y; }
  }
  if (!ok(bestY)) return NaN;
  const lo = Math.max(a, best - h), hi = Math.min(b, best + h);
  let x = brentMin(g, lo, hi);
  if (!(g(x) <= bestY)) x = best;
  // polish: the minimiser is only accurate to ~√ε, so solve f'(x) = 0 nearby
  const d = Math.max(1e-6 * Math.max(1, Math.abs(x)), h / 50);
  const fp = (t: number) => derivative(f, t);
  const l = Math.max(a, x - d), r = Math.min(b, x + d);
  if (fp(l) * fp(r) < 0) {
    const xr = brentRoot(fp, l, r, 1e-15);
    if (Number.isFinite(xr) && g(xr) <= g(x) + 1e-12 * (1 + Math.abs(g(x)))) x = xr;
  }
  return tidy(x);
}

/** Derivative by Richardson-extrapolated central differences. */
export function derivative(f: Fn1, x: number): number {
  let h = 1e-3 * Math.max(1, Math.abs(x));
  const D: number[][] = [];
  for (let i = 0; i < 5; i++) {
    D[i] = [(f(x + h) - f(x - h)) / (2 * h)];
    for (let j = 1; j <= i; j++) {
      const p = 4 ** j;
      D[i][j] = (p * D[i][j - 1] - D[i - 1][j - 1]) / (p - 1);
    }
    h /= 2;
  }
  return D[4][4];
}

export function secondDerivative(f: Fn1, x: number): number {
  const h = 1e-4 * Math.max(1, Math.abs(x));
  return (f(x + h) - 2 * f(x) + f(x - h)) / (h * h);
}

// 15-point Gauss–Kronrod nodes/weights
const XGK = [0.991455371120812639, 0.949107912342758525, 0.864864423359769073, 0.741531185599394440,
  0.586087235467691130, 0.405845151377397167, 0.207784955007898468, 0];
const WGK = [0.022935322010529225, 0.063092092629978553, 0.104790010322250184, 0.140653259715525919,
  0.169004726639267903, 0.190350578064785410, 0.204432940075298892, 0.209482141084727828];
const WG = [0.129484966168869693, 0.279705391489276668, 0.381830050505118945, 0.417959183673469388];

function gk15(f: Fn1, a: number, b: number): [number, number] {
  const c = (a + b) / 2, h = (b - a) / 2;
  const fc = f(c);
  let k = fc * WGK[7], g = fc * WG[3];
  for (let j = 0; j < 7; j++) {
    const dx = h * XGK[j];
    const s = f(c - dx) + f(c + dx);
    k += WGK[j] * s;
    if (j % 2 === 1) g += WG[(j - 1) / 2] * s;
  }
  return [k * h, Math.abs((k - g) * h)];
}

/** Adaptive Gauss–Kronrod integral of f from a to b. */
export function integrate(f: Fn1, a: number, b: number, tol = 1e-11): number {
  if (a === b) return 0;
  if (a > b) return -integrate(f, b, a, tol);
  const stack: [number, number, number][] = [[a, b, 0]];
  let total = 0, evals = 0;
  while (stack.length) {
    const [x0, x1, depth] = stack.pop()!;
    const [v, err] = gk15(f, x0, x1);
    evals += 15;
    if (!ok(v)) return NaN;
    if (err <= Math.max(tol * (x1 - x0) / (b - a), 1e-15 * Math.abs(v)) || depth > 40 || evals > 200000) total += v;
    else { const m = (x0 + x1) / 2; stack.push([x0, m, depth + 1], [m, x1, depth + 1]); }
  }
  return tidy(total);
}

/** Point of inflection in [a, b]: sign change of f''. */
export function findInflection(f: Fn1, a0: number, b0: number): number {
  const [a, b] = order(a0, b0);
  const f2 = (x: number) => secondDerivative(f, x);
  const n = 200, h = (b - a) / n;
  let px = a, py = f2(a);
  for (let i = 1; i <= n; i++) {
    const x = a + i * h, y = f2(x);
    if (ok(py) && ok(y) && py * y < 0) {
      // refine with f'' computed from the more accurate first derivative
      const d1 = (t: number) => derivative(f, t);
      // f'' > 0 then < 0 means f' has a maximum there, and vice versa
      const r = brentMin(t => (py > 0 ? -d1(t) : d1(t)), px - h, x + h);
      const xr = r >= px - h && r <= x + h ? r : brentRoot(f2, px, x, 1e-10);
      return tidy(xr);
    }
    px = x; py = y;
  }
  return NaN;
}
