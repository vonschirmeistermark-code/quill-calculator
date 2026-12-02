// Expression parser and compiler for the Graphs app.
// Accepts handheld-style linear input: x^2+6x+8, 2sin(x), √(x), x², ℯ^x,
// f1(x)+f2(x), and domain restrictions such as  x^2 | x>0 and x<3.
// Compiles to a plain JS closure so curves can be sampled thousands of
// times per redraw without touching the CAS.

export type Node =
  | { k: 'num'; v: number }
  | { k: 'var'; name: string }
  | { k: 'un'; op: '-' | '!' | 'not'; a: Node }
  | { k: 'bin'; op: string; a: Node; b: Node }
  | { k: 'call'; name: string; args: Node[] };

export class ExprError extends Error {}

type Tok = { t: 'num' | 'id' | 'op'; v: string; pos: number };

const FUNCS: Record<string, number> = {
  sin: 1, cos: 1, tan: 1, asin: 1, acos: 1, atan: 1,
  'sin⁻¹': 1, 'cos⁻¹': 1, 'tan⁻¹': 1, arcsin: 1, arccos: 1, arctan: 1,
  sec: 1, csc: 1, cot: 1, sinh: 1, cosh: 1, tanh: 1,
  ln: 1, log: -1, exp: 1, sqrt: 1, abs: 1, floor: 1, ceiling: 1, ceil: 1,
  round: -1, int: 1, iPart: 1, fPart: 1, sign: 1, root: -1, mod: 2, min: 2, max: 2,
  nCr: 2, nPr: 2,
};

const CONSTS: Record<string, number> = { 'π': Math.PI, pi: Math.PI, 'ℯ': Math.E, e: Math.E };

/** Is `name` a reference to another graph, like f1, f12, u3, r2, x1, y1? */
export function isRef(name: string): boolean {
  return /^(f|u|r|x|y)\d+$/.test(name);
}

function normalise(src: string): string {
  return src
    .replace(/[−–]/g, '-')
    .replace(/[·×]/g, '*')
    .replace(/÷/g, '/')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/≠/g, '/=')
    .replace(/\*\*/g, '^')
    .replace(/ᴇ/g, 'E');
}

function tokenize(input: string): Tok[] {
  const s = normalise(input);
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === ' ' || c === '\t') { i++; continue; }
    // number: 12, 1.5, .5, 2E-3
    if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)(E[+-]?\d+)?/.exec(s.slice(i));
      if (!m) throw new ExprError(`Unexpected "${c}"`);
      out.push({ t: 'num', v: m[0], pos: i });
      i += m[0].length;
      continue;
    }
    if (/[A-Za-zπθℯα-ωΑ-Ω_]/.test(c)) {
      let m = /^[A-Za-zθα-ωΑ-Ω_][A-Za-z0-9θα-ωΑ-Ω_]*(⁻¹)?/.exec(s.slice(i));
      if (c === 'π' || c === 'ℯ') m = [c] as unknown as RegExpExecArray;
      const v = m![0];
      out.push({ t: 'id', v, pos: i });
      i += v.length;
      continue;
    }
    const two = s.slice(i, i + 2);
    if (['<=', '>=', '/=', '⁻¹'].includes(two)) { out.push({ t: 'op', v: two, pos: i }); i += 2; continue; }
    if ('+-*/^()=<>|,!²³√'.includes(c)) { out.push({ t: 'op', v: c, pos: i }); i++; continue; }
    throw new ExprError(`Unexpected "${c}"`);
  }
  return out;
}

class Parser {
  i = 0;
  constructor(private toks: Tok[]) {}
  peek(): Tok | undefined { return this.toks[this.i]; }
  isOp(v: string): boolean { const t = this.peek(); return !!t && t.t === 'op' && t.v === v; }
  isId(v: string): boolean { const t = this.peek(); return !!t && t.t === 'id' && t.v === v; }
  eat(v: string): void {
    if (!this.isOp(v)) throw new ExprError(this.peek() ? `Expected "${v}"` : `Missing "${v}"`);
    this.i++;
  }

  top(): Node {
    if (!this.peek()) throw new ExprError('Empty expression');
    let n = this.or();
    if (this.isOp('|')) { this.i++; n = { k: 'bin', op: '|', a: n, b: this.or() }; }
    if (this.peek()) throw new ExprError(`Unexpected "${this.peek()!.v}"`);
    return n;
  }
  or(): Node {
    let n = this.and();
    while (this.isId('or') || this.isId('xor')) { const op = this.peek()!.v; this.i++; n = { k: 'bin', op, a: n, b: this.and() }; }
    return n;
  }
  and(): Node {
    let n = this.not();
    while (this.isId('and')) { this.i++; n = { k: 'bin', op: 'and', a: n, b: this.not() }; }
    return n;
  }
  not(): Node {
    if (this.isId('not')) { this.i++; return { k: 'un', op: 'not', a: this.not() }; }
    return this.cmp();
  }
  cmp(): Node {
    let n = this.add();
    // chained comparisons: 0<x<3 means 0<x and x<3
    let prev = n; let acc: Node | null = null;
    while (true) {
      const t = this.peek();
      if (!t || t.t !== 'op' || !['<', '>', '<=', '>=', '=', '/='].includes(t.v)) break;
      this.i++;
      const rhs = this.add();
      const c: Node = { k: 'bin', op: t.v, a: prev, b: rhs };
      acc = acc ? { k: 'bin', op: 'and', a: acc, b: c } : c;
      prev = rhs;
    }
    return acc ?? n;
  }
  add(): Node {
    let n = this.mul();
    while (this.isOp('+') || this.isOp('-')) {
      const op = this.peek()!.v; this.i++;
      n = { k: 'bin', op, a: n, b: this.mul() };
    }
    return n;
  }
  startsOperand(): boolean {
    const t = this.peek();
    if (!t) return false;
    if (t.t === 'num') return true;
    if (t.t === 'id') return !['and', 'or', 'xor', 'not'].includes(t.v);
    return t.v === '(' || t.v === '√';
  }
  mul(): Node {
    let n = this.unary();
    while (true) {
      if (this.isOp('*') || this.isOp('/')) {
        const op = this.peek()!.v; this.i++;
        n = { k: 'bin', op, a: n, b: this.unary() };
      } else if (this.startsOperand()) {
        // implicit multiplication: 2x, 3(x+1), x sin(x), (x+1)(x-1)
        n = { k: 'bin', op: '*', a: n, b: this.pow() };
      } else break;
    }
    return n;
  }
  unary(): Node {
    if (this.isOp('-')) { this.i++; return { k: 'un', op: '-', a: this.unary() }; }
    if (this.isOp('+')) { this.i++; return this.unary(); }
    return this.pow();
  }
  pow(): Node {
    const base = this.postfix();
    if (this.isOp('^')) { this.i++; return { k: 'bin', op: '^', a: base, b: this.unary() }; }
    return base;
  }
  postfix(): Node {
    let n = this.primary();
    while (true) {
      if (this.isOp('!')) { this.i++; n = { k: 'un', op: '!', a: n }; }
      else if (this.isOp('²')) { this.i++; n = { k: 'bin', op: '^', a: n, b: { k: 'num', v: 2 } }; }
      else if (this.isOp('³')) { this.i++; n = { k: 'bin', op: '^', a: n, b: { k: 'num', v: 3 } }; }
      else if (this.isOp('⁻¹')) { this.i++; n = { k: 'bin', op: '^', a: n, b: { k: 'num', v: -1 } }; }
      else break;
    }
    return n;
  }
  args(): Node[] {
    this.eat('(');
    const a: Node[] = [];
    if (!this.isOp(')')) {
      a.push(this.or());
      while (this.isOp(',')) { this.i++; a.push(this.or()); }
    }
    this.eat(')');
    return a;
  }
  primary(): Node {
    const t = this.peek();
    if (!t) throw new ExprError('Incomplete expression');
    if (t.t === 'num') { this.i++; return { k: 'num', v: parseFloat(t.v) }; }
    if (t.t === 'op' && t.v === '(') { this.i++; const n = this.or(); this.eat(')'); return n; }
    if (t.t === 'op' && t.v === '√') {
      this.i++;
      const a = this.isOp('(') ? this.args() : [this.postfix()];
      if (a.length !== 1) throw new ExprError('√ takes one argument');
      return { k: 'call', name: 'sqrt', args: a };
    }
    if (t.t === 'id') {
      this.i++;
      const name = t.v;
      if (name in CONSTS) return { k: 'num', v: CONSTS[name] };
      const next = this.peek();
      const hasParen = !!next && next.t === 'op' && next.v === '(';
      if (name in FUNCS || isRef(name)) {
        if (!hasParen) {
          if (isRef(name)) throw new ExprError(`${name} needs an argument, like ${name}(x)`);
          throw new ExprError(`${name} needs brackets, like ${name}(x)`);
        }
        const args = this.args();
        const n = FUNCS[name];
        if (n > 0 && args.length !== n) throw new ExprError(`${name} takes ${n} argument${n > 1 ? 's' : ''}`);
        if (isRef(name) && args.length !== 1) throw new ExprError(`${name} takes one argument`);
        return { k: 'call', name, args };
      }
      return { k: 'var', name };
    }
    throw new ExprError(`Unexpected "${t.v}"`);
  }
}

export function parse(src: string): Node {
  return new Parser(tokenize(src)).top();
}

/** Free variables used by an expression (excluding function references). */
export function freeVars(n: Node, out = new Set<string>()): Set<string> {
  if (n.k === 'var') out.add(n.name);
  else if (n.k === 'un') freeVars(n.a, out);
  else if (n.k === 'bin') { freeVars(n.a, out); freeVars(n.b, out); }
  else if (n.k === 'call') n.args.forEach(a => freeVars(a, out));
  return out;
}

export function refs(n: Node, out = new Set<string>()): Set<string> {
  if (n.k === 'un') refs(n.a, out);
  else if (n.k === 'bin') { refs(n.a, out); refs(n.b, out); }
  else if (n.k === 'call') { if (isRef(n.name)) out.add(n.name); n.args.forEach(a => refs(a, out)); }
  return out;
}

export type Env = Record<string, number>;
export type Fn1 = (v: number) => number;
export interface CompileOpts {
  degrees?: boolean;
  /** Resolve f1, u2, … to a callable; return undefined if it doesn't exist. */
  resolve?: (name: string) => Fn1 | undefined;
  /** Extra named constants (stored variables). */
  vars?: Record<string, number>;
}

function factorial(n: number): number {
  if (n < 0 || !Number.isInteger(n)) return gamma(n + 1);
  if (n > 170) return Infinity;
  let r = 1; for (let i = 2; i <= n; i++) r *= i; return r;
}
function gamma(z: number): number {
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
  z -= 1;
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  let x = c[0]; for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
  const t = z + g + 0.5;
  return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x;
}
function nCr(n: number, r: number): number {
  if (r < 0 || r > n) return 0;
  return Math.round(factorial(n) / (factorial(r) * factorial(n - r)));
}

/** Real-valued power, including odd roots of negatives: (−8)^(1/3) = −2. */
function rpow(a: number, b: number): number {
  if (a >= 0 || Number.isInteger(b)) return Math.pow(a, b);
  // b non-integer, a negative: real result only if b = p/q with q odd
  for (let q = 3; q <= 99; q += 2) {
    const p = b * q;
    if (Math.abs(p - Math.round(p)) < 1e-9) {
      const r = Math.pow(-a, b);
      return Math.round(p) % 2 === 0 ? r : -r;
    }
  }
  return NaN;
}

let depth = 0;

export function compile(n: Node, opts: CompileOpts = {}): (env: Env) => number {
  const toRad = opts.degrees ? Math.PI / 180 : 1;
  const fromRad = opts.degrees ? 180 / Math.PI : 1;
  const c = (m: Node): ((e: Env) => number) => {
    switch (m.k) {
      case 'num': { const v = m.v; return () => v; }
      case 'var': {
        const name = m.name;
        if (opts.vars && name in opts.vars) { const v = opts.vars[name]; return () => v; }
        return e => {
          const v = e[name];
          if (v === undefined) throw new ExprError(`"${name}" is not defined`);
          return v;
        };
      }
      case 'un': {
        const a = c(m.a);
        if (m.op === '-') return e => -a(e);
        if (m.op === 'not') return e => (a(e) ? 0 : 1);
        return e => factorial(a(e));
      }
      case 'bin': {
        const a = c(m.a), b = c(m.b);
        switch (m.op) {
          case '+': return e => a(e) + b(e);
          case '-': return e => a(e) - b(e);
          case '*': return e => a(e) * b(e);
          case '/': return e => a(e) / b(e);
          case '^': return e => rpow(a(e), b(e));
          case '<': return e => +(a(e) < b(e));
          case '>': return e => +(a(e) > b(e));
          case '<=': return e => +(a(e) <= b(e));
          case '>=': return e => +(a(e) >= b(e));
          case '=': return e => +(a(e) === b(e));
          case '/=': return e => +(a(e) !== b(e));
          case 'and': return e => +(!!a(e) && !!b(e));
          case 'or': return e => +(!!a(e) || !!b(e));
          case 'xor': return e => +(!!a(e) !== !!b(e));
          case '|': return e => (b(e) ? a(e) : NaN);
        }
        throw new ExprError(`Unknown operator ${m.op}`);
      }
      case 'call': {
        const args = m.args.map(c);
        const a = args[0], b = args[1];
        const name = m.name;
        if (isRef(name)) {
          return e => {
            const f = opts.resolve?.(name);
            if (!f) throw new ExprError(`${name} is not defined`);
            if (depth > 40) return NaN; // circular definition guard
            depth++;
            try { return f(a(e)); } finally { depth--; }
          };
        }
        switch (name) {
          case 'sin': return e => Math.sin(a(e) * toRad);
          case 'cos': return e => Math.cos(a(e) * toRad);
          case 'tan': return e => Math.tan(a(e) * toRad);
          case 'sec': return e => 1 / Math.cos(a(e) * toRad);
          case 'csc': return e => 1 / Math.sin(a(e) * toRad);
          case 'cot': return e => 1 / Math.tan(a(e) * toRad);
          case 'asin': case 'sin⁻¹': case 'arcsin': return e => Math.asin(a(e)) * fromRad;
          case 'acos': case 'cos⁻¹': case 'arccos': return e => Math.acos(a(e)) * fromRad;
          case 'atan': case 'tan⁻¹': case 'arctan': return e => Math.atan(a(e)) * fromRad;
          case 'sinh': return e => Math.sinh(a(e));
          case 'cosh': return e => Math.cosh(a(e));
          case 'tanh': return e => Math.tanh(a(e));
          case 'ln': return e => Math.log(a(e));
          case 'log': return args.length === 2 ? e => Math.log(a(e)) / Math.log(b(e)) : e => Math.log10(a(e));
          case 'exp': return e => Math.exp(a(e));
          case 'sqrt': return e => Math.sqrt(a(e));
          case 'root': return args.length === 2 ? e => rpow(a(e), 1 / b(e)) : e => Math.sqrt(a(e));
          case 'abs': return e => Math.abs(a(e));
          case 'floor': case 'int': return e => Math.floor(a(e));
          case 'ceiling': case 'ceil': return e => Math.ceil(a(e));
          case 'iPart': return e => Math.trunc(a(e));
          case 'fPart': return e => { const v = a(e); return v - Math.trunc(v); };
          case 'round': return args.length === 2
            ? e => { const p = 10 ** b(e); return Math.round(a(e) * p) / p; }
            : e => Math.round(a(e));
          case 'sign': return e => Math.sign(a(e));
          case 'mod': return e => { const x = a(e), y = b(e); return y === 0 ? x : x - y * Math.floor(x / y); };
          case 'min': return e => Math.min(a(e), b(e));
          case 'max': return e => Math.max(a(e), b(e));
          case 'nCr': return e => nCr(a(e), b(e));
          case 'nPr': return e => { const n = a(e), r = b(e); return r < 0 || r > n ? 0 : Math.round(factorial(n) / factorial(n - r)); };
        }
        throw new ExprError(`Unknown function ${name}`);
      }
    }
  };
  return c(n);
}

/** Parse + compile a function of one variable. Throws ExprError on bad input. */
export function compileFn(src: string, variable: string, opts: CompileOpts = {}): Fn1 {
  const ast = parse(src);
  for (const v of freeVars(ast)) {
    if (v !== variable && !(opts.vars && v in opts.vars)) throw new ExprError(`"${v}" is not defined`);
  }
  const f = compile(ast, opts);
  return (v: number) => {
    try { return f({ [variable]: v }); } catch { return NaN; }
  };
}

// ---------- pretty printing, handheld style: x²+6·x+8 ----------

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
const PREC: Record<string, number> = { '|': 0, or: 1, xor: 1, and: 2, '<': 3, '>': 3, '<=': 3, '>=': 3, '=': 3, '/=': 3, '+': 4, '-': 4, '*': 5, '/': 5, '^': 7 };
const SHOW: Record<string, string> = { '*': '·', '<=': '≤', '>=': '≥', '/=': '≠', '-': '−', and: ' and ', or: ' or ', xor: ' xor ', '|': ' | ' };

function fmtNum(v: number): string {
  if (v === Math.PI) return 'π';
  if (v === Math.E) return 'ℯ';
  return String(v).replace('-', '−');
}

export function display(n: Node, parent = 0): string {
  switch (n.k) {
    case 'num': return fmtNum(n.v);
    case 'var': return n.name;
    case 'un': {
      if (n.op === '!') return display(n.a, 8) + '!';
      if (n.op === 'not') return 'not ' + display(n.a, 6);
      const s = '−' + display(n.a, 6);
      return parent > 5 ? `(${s})` : s;
    }
    case 'call':
      if (n.name === 'sqrt') return '√(' + display(n.args[0]) + ')';
      return n.name + '(' + n.args.map(a => display(a)).join(',') + ')';
    case 'bin': {
      const p = PREC[n.op];
      if (n.op === '^' && n.b.k === 'num' && Number.isInteger(n.b.v) && Math.abs(n.b.v) < 1000) {
        const base = display(n.a, 8);
        return base + String(n.b.v).split('').map(ch => SUP[ch]).join('');
      }
      if (n.op === '^') {
        const s = display(n.a, 8) + '^' + display(n.b, 8);
        return s;
      }
      const s = display(n.a, p) + (SHOW[n.op] ?? n.op) + display(n.b, p + (n.op === '-' || n.op === '/' ? 1 : 0));
      return p < parent ? `(${s})` : s;
    }
  }
}

/** Pretty-print source text; falls back to the raw text if it doesn't parse. */
export function prettify(src: string): string {
  try { return display(parse(src)); } catch { return src; }
}
