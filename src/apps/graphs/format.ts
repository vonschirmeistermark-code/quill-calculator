// Number display, handheld style: Unicode minus, Float n = n significant
// figures, Fix n = n decimal places. Graphs defaults to Float 3.

export type Digits = { mode: 'float' | 'fix'; n: number };

export const DEFAULT_DIGITS: Digits = { mode: 'float', n: 3 };

export function fmt(v: number, d: Digits = DEFAULT_DIGITS): string {
  if (Number.isNaN(v)) return 'undef';
  if (!Number.isFinite(v)) return v > 0 ? '∞' : '−∞';
  if (v === 0 || Object.is(v, -0)) return '0';
  let s: string;
  if (d.mode === 'fix') {
    s = v.toFixed(d.n);
  } else {
    const a = Math.abs(v);
    if (a >= 1e12 || a < 1e-4) {
      const [m, e] = v.toExponential(Math.max(0, d.n - 1)).split('e');
      s = stripZeros(m) + 'ᴇ' + String(parseInt(e, 10));
    } else {
      s = stripZeros(v.toPrecision(d.n));
      if (s.includes('e')) s = stripZeros(Number(s).toString());
    }
  }
  if (/^-0(\.0*)?$/.test(s)) s = s.slice(1);
  return s.replace(/-/g, '−');
}

function stripZeros(s: string): string {
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}

/** Full-precision value for the result tooltip (12 significant figures). */
export function fmtFull(v: number): string {
  return fmt(v, { mode: 'float', n: 12 });
}

export function fmtPoint(x: number, y: number, d: Digits = DEFAULT_DIGITS): string {
  return `(${fmt(x, d)},${fmt(y, d)})`;
}
