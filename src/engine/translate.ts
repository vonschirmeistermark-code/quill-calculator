// Turns what the user typed (with the handheld's symbols) into Giac syntax.

const SYMBOLS: [RegExp, string][] = [
  [/[·×]/g, "*"],
  [/÷/g, "/"],
  [/[−‾]/g, "-"],
  [/π/g, "pi"],
  [/\{/g, "["], // the handheld writes lists in braces
  [/\}/g, "]"],
  [/√\(/g, "sqrt("],
  [/→/g, "=>"],
  [/≤/g, "<="],
  [/≥/g, ">="],
  [/≠/g, "!="],
  [/ᴇ/g, "e"],
  [/∞/g, "inf"],
  [/²/g, "^2"],
  [/°/g, "*pi/180"],
  [/\bans\b/g, "qans"],
  [/\blog\(/g, "tlog("],
  [/\bmod\(/g, "tmod("],
  [/\bnDeriv\(/g, "qnDeriv("],
  [/\barcLen\(/g, "qarcLen("],
  [/\bsimult\(/g, "qsimult("],
  [/\broot\(/g, "surd("], // root(x,n) is the nth root, like the handheld
  [/ΣInt\(/g, "sumInt("],
  [/ΣPrn\(/g, "sumPrn("],
];

export function toGiac(input: string): string {
  let s = input.trim();
  // Define f(x)=expr  ->  f(x):=expr
  const def = s.match(/^Define\s*(.+?)\s*=\s*(.+)$/i);
  if (def) s = `${def[1]}:=${def[2]}`;
  // DelVar a,b  ->  purge(a,b)
  const del = s.match(/^DelVar\s*(.+)$/i);
  if (del) s = `purge(${del[1]})`;
  for (const [re, rep] of SYMBOLS) s = s.replace(re, rep);
  // optional arguments left out, as in amortTbl(12,60,10,5000,,,12,12)
  while (/,\s*,/.test(s)) s = s.replace(/,\s*,/, ",undef,");
  s = s.replace(/,\s*\)/g, ")");
  // close any brackets left open, as the handheld does
  let open = 0;
  for (const c of s) {
    if (c === "(") open++;
    else if (c === ")") open = Math.max(0, open - 1);
  }
  return s + ")".repeat(open);
}

/** True when a Giac result text is a whole number, a fraction, or a list/matrix of those. */
export function isRationalText(out: string): boolean {
  const s = out.replace(/^(list|matrix|seq)\[/, "[");
  return /\d/.test(s) && /^[\d\s\-+/*[\](),.e]*$/.test(s) && !/\d\.\d*|\de[-+]?\d/.test(s);
}

/** Tidy Giac's LaTeX of a decimal result to look like the handheld: 2.0 -> 2., 1e+21 -> 1ᴇ21. */
export function tidyFloatLatex(tex: string): string {
  return tex
    .replace(/(\d)\.0(?!\d)/g, "$1.")
    .replace(/(\d)e\+?(-?)0*(\d+)/g, "$1\\mathrm{E}$2$3")
    .replace(/\\cdot\s*10\^\{(-?\d+)\}/g, "\\mathrm{E}$1");
}
