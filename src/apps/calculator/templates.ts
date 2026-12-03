// Linear templates such as "nCr(□,)" turned into 2D LaTeX for the entry line.

const LATEX_FUNCS: Record<string, string> = {
  sin: "\\sin",
  cos: "\\cos",
  tan: "\\tan",
  csc: "\\csc",
  sec: "\\sec",
  cot: "\\cot",
  ln: "\\ln",
  log: "\\log",
};

/** "nCr(□,)" -> "\operatorname{nCr}\left(#?,#?\right)" ; "√(□)" -> "\sqrt{#?}" */
export function templateToLatex(t: string): string {
  const special: Record<string, string> = {
    "√(□)": "\\sqrt{#?}",
    "√(": "\\sqrt{#?}",
    "root(□,)": "\\sqrt[#?]{#?}",
    "root(": "\\sqrt[#?]{#?}",
    "abs(□)": "\\left|#?\\right|",
    "(□)/()": "\\frac{#?}{#?}",
    "^(□)": "^{#?}",
    "^": "^{#?}",
    "^2": "^{2}",
    "e^(": "e^{#?}",
    "10^(": "10^{#?}",
    "(□)^-1": "\\left(#?\\right)^{-1}",
    "[[□,],[,]]": "\\begin{bmatrix}#? & #?\\\\ #? & #?\\end{bmatrix}",
  };
  if (special[t]) return special[t];
  // fill empty argument slots with boxes, then turn brackets into 2D fences
  let x = t;
  for (let k = 0; k < 3; k++) x = x.replace(/([([,])(?=[,)\]])/g, "$1□");
  x = x
    .replace(/([A-Za-z]{2,})\(/g, (_, name: string) => `${LATEX_FUNCS[name] ?? `\\operatorname{${name}}`}\\left(`)
    .replace(/(?<!\\left)\(/g, "\\left(")
    .replace(/\)/g, "\\right)")
    .replace(/\[/g, "\\left[")
    .replace(/\]/g, "\\right]")
    .replace(/□/g, "#?")
    .replace(/·/g, "\\cdot ");
  return x;
}
