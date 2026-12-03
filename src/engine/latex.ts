// Turns the LaTeX that the 2D entry line (MathLive) produces into the
// linear text the rest of the engine understands (then toGiac() finishes it).

const FUNCS = new Set(["sin", "cos", "tan", "csc", "sec", "cot", "arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "ln", "log", "exp", "det", "gcd", "max", "min", "lim", "mod"]);

const SYMBOLS: Record<string, string> = {
  cdot: "·",
  times: "·",
  div: "/",
  pi: "π",
  infty: "∞",
  le: "≤",
  leq: "≤",
  ge: "≥",
  geq: "≥",
  ne: "≠",
  neq: "≠",
  to: "→",
  rightarrow: "→",
  degree: "°",
  circ: "°",
  exponentialE: "e",
  imaginaryI: "i",
  lbrace: "{",
  rbrace: "}",
  "{": "{",
  "}": "}",
  vert: "|",
  mid: "|",
  "|": "|",
  "%": "%",
  "#": "#",
  "&": "&",
  "_": "_",
  " ": "",
  ",": "",
  ";": "",
  ":": "",
  "!": "",
  quad: "",
  qquad: "",
};

type Tok = { t: "cmd" | "ch"; v: string };

function tokenize(s: string): Tok[] {
  const out: Tok[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "\\") {
      let j = i + 1;
      if (/[a-zA-Z]/.test(s[j] ?? "")) while (/[a-zA-Z]/.test(s[j] ?? "")) j++;
      else j++;
      out.push({ t: "cmd", v: s.slice(i + 1, j) });
      i = j - 1;
    } else if (c !== " " && c !== "\n") out.push({ t: "ch", v: c });
  }
  return out;
}

export function latexToLinear(latex: string): string {
  const toks = tokenize(latex);
  let i = 0;

  const group = (): string => {
    // a {…} group or a single token
    if (toks[i]?.v === "{" && toks[i].t === "ch") {
      i++;
      const s = seq("}");
      i++;
      return s;
    }
    return one();
  };

  const optional = (): string | null => {
    if (toks[i]?.t === "ch" && toks[i].v === "[") {
      i++;
      const s = seq("]");
      i++;
      return s;
    }
    return null;
  };

  const paren = (s: string) => (/^[\w.π]+$/.test(s) ? s : `(${s})`);

  function one(): string {
    const tk = toks[i++];
    if (!tk) return "";
    if (tk.t === "ch") {
      if (tk.v === "^") return "^" + paren(group());
      if (tk.v === "_") return "_" + group();
      return tk.v;
    }
    const c = tk.v;
    switch (c) {
      case "frac":
      case "dfrac":
      case "tfrac": {
        const a = group();
        const b = group();
        return `(${a})/(${b})`;
      }
      case "sqrt": {
        const n = optional();
        const a = group();
        return n ? `root(${a},${n})` : `√(${a})`;
      }
      case "left": {
        const open = toks[i++];
        const o = open.t === "cmd" ? open.v : open.v;
        const inner = seq("right");
        i++; // \right
        const close = toks[i++];
        void close;
        if (o === "|" || o === "vert") return `abs(${inner})`;
        if (o === "{" || o === "lbrace") return `{${inner}}`;
        if (o === "[") return `[${inner}]`;
        if (o === "." ) return inner;
        return `(${inner})`;
      }
      case "operatorname":
      case "mathrm":
      case "text":
      case "textrm":
      case "mathit":
      case "mathbf":
      case "mathsf":
      case "mathtt":
      case "operatorname*": {
        const s = group();
        return s === "E" ? "ᴇ" : s;
      }
      case "placeholder":
        optional();
        group();
        return "";
      case "begin": {
        const env = group();
        const rows: string[][] = [[""]];
        while (i < toks.length && !(toks[i].t === "cmd" && toks[i].v === "end")) {
          const tk2 = toks[i];
          if (tk2.t === "ch" && tk2.v === "&") {
            rows[rows.length - 1].push("");
            i++;
          } else if (tk2.t === "cmd" && tk2.v === "\\") {
            rows.push([""]);
            i++;
          } else {
            const r = rows[rows.length - 1];
            r[r.length - 1] += one();
          }
        }
        i++;
        group();
        if (/matrix|array/.test(env)) return "[" + rows.filter((r) => r.join("") !== "").map((r) => `[${r.join(",")}]`).join(",") + "]";
        return rows.map((r) => r.join(",")).join(",");
      }
      case "\\":
        return ",";
    }
    if (FUNCS.has(c)) return c;
    if (c in SYMBOLS) return SYMBOLS[c];
    return c; // unknown command: keep its name
  }

  function seq(until: string): string {
    let s = "";
    while (i < toks.length) {
      const tk = toks[i];
      if (until === "}" && tk.t === "ch" && tk.v === "}") break;
      if (until === "]" && tk.t === "ch" && tk.v === "]") break;
      if (until === "right" && tk.t === "cmd" && tk.v === "right") break;
      s += one();
    }
    return s;
  }

  return seq("");
}
