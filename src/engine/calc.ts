import { engineReady, giacCall, giacRaw } from "./giac";
import { INTERNAL_NAMES, PRELUDE } from "./prelude";
import { isRationalText, tidyFloatLatex, toGiac } from "./translate";

export type CalcSettings = {
  angle: "rad" | "deg";
  digits: number; // significant digits shown for decimals ("Float 6")
  mode: "auto" | "exact" | "approx";
  cas: boolean; // exact symbolic answers (CAS) vs numeric-only (non-CAS)
};

export const DEFAULT_SETTINGS: CalcSettings = { angle: "rad", digits: 6, mode: "auto", cas: false };

export type CalcResult =
  | { ok: true; inputLatex: string; outputLatex: string; text: string }
  | { ok: false; inputLatex: string; error: string };

let booted: Promise<void> | null = null;
let lastAngle: string | null = null;

export function bootCalc(): Promise<void> {
  if (!booted)
    booted = (async () => {
      await engineReady();
      for (const line of PRELUDE) await giacRaw(line);
    })();
  return booted;
}

/** Escape typed text so KaTeX shows it literally. */
const texText = (t: string) =>
  t.replace(/[\\{}$&#%_^~]/g, (c) =>
    c === "\\" ? "\\backslash{}" : c === "^" ? "\\textasciicircum{}" : c === "~" ? "\\textasciitilde{}" : "\\" + c,
  );

/** The handheld writes lists in braces {1,2,3}; matrices keep their brackets. */
function listBraces(tex: string, text: string): string {
  const t = text.replace(/^(list|matrix)/, "");
  if (t.startsWith("[["))
    return tex.replace(/\\left\(\s*\\begin\{array\}/g, "\\left[\\begin{array}").replace(/\\end\{array\}\s*\\right\)/g, "\\end{array}\\right]");
  if (!t.startsWith("[")) return tex;
  const m = tex.trim().match(/^\[(.*)\]$/s);
  return m ? `\\{${m[1]}\\}` : tex;
}

const unquote = (s: string) => s.trim().replace(/^"/, "").replace(/"$/, "");
/** Show the app's internal names the way the user typed them. */
const fixNames = (tex: string) => tex.replace(/\\mathrm\{qans\}|\bqans\b/g, "\\mathrm{ans}").replace(/\btlog\b/g, "log").replace(/\btmod\b/g, "mod").replace(/\bq(nDeriv|arcLen|simult)\b/g, "$1").replace(/\bsum(Int|Prn)\b/g, "Σ$1");

async function latexOf(expr: string): Promise<string> {
  return fixNames(unquote(await giacRaw(`latex(${expr})`)));
}

function errorFrom(out: string, logs: string[]): string | null {
  if (out.startsWith("GIAC_ERROR:")) {
    const msg = out.replace(/^GIAC_ERROR:\s*/, "");
    if (/Too few arguments/i.test(msg)) return "Too few arguments";
    if (/Bad Argument Type/i.test(msg)) return "Argument must be a number";
    return msg.replace(/^Error:\s*/, "");
  }
  if (logs.some((l) => /syntax error/i.test(l))) return "Syntax error";
  if (out === "undef" && logs.some((l) => /Error/i.test(l))) return "Invalid input";
  return null;
}

/** Evaluate one entry line of the Calculator. `forceApprox` is ctrl+enter (≈). */
export async function calculate(entry: string, settings: CalcSettings, forceApprox = false): Promise<CalcResult> {
  await bootCalc();
  if (lastAngle !== settings.angle) {
    await giacRaw(`angle_radian:=${settings.angle === "rad" ? 1 : 0}`);
    lastAngle = settings.angle;
  }
  const code = toGiac(entry);
  let inputLatex = entry;
  try {
    const q = await giacRaw(`latex(quote(${code}))`);
    // Giac's LaTeX drops the brackets of lists inside calls, so show those as typed
    if (!q.startsWith("GIAC_ERROR") && !/\[/.test(code)) inputLatex = fixNames(unquote(q));
    else inputLatex = `\\text{${texText(entry)}}`;
  } catch {
    /* keep plain text */
  }

  const reply = await giacCall(code);
  const out = reply.out.trim();
  const logs = reply.logs;
  const err = errorFrom(out, logs);
  if (err) return { ok: false, inputLatex, error: err };

  // A definition (Define f(x)=…, f(x):=…) answers "Done", as on the handheld.
  if (/^\(.*\)->/.test(out) || /^purge\(/.test(code)) {
    return { ok: true, inputLatex: `\\text{${texText(entry)}}`, outputLatex: "\\text{Done}", text: "Done" };
  }

  await giacRaw("qres:=ans()");
  const exactText = unquote(await giacRaw("string(qres)"));
  const free = (await giacRaw("lname(qres)")).replace(/^\[|\]$/g, "").split(",").filter((n) => n && !INTERNAL_NAMES.has(n));

  if (!settings.cas && free.length > 0 && !/^"/.test(out))
    return { ok: false, inputLatex, error: `Variable is not defined: ${free[0]}` };

  await giacRaw("qans:=qres");
  if (out.startsWith('"')) return { ok: true, inputLatex, outputLatex: `\\text{${unquote(out)}}`, text: unquote(out) };

  const wantApprox =
    forceApprox ||
    settings.mode === "approx" ||
    (settings.mode === "auto" && !settings.cas && !isRationalText(exactText) && free.length === 0) ||
    /\d{13,}/.test(exactText) || // very long whole numbers show as 1.18059E21
    /\d\.\d*|\d\./.test(exactText); // decimals in, decimals out

  if (wantApprox && free.length === 0) {
    const approx = unquote(await giacRaw(`string(evalf(qres,${settings.digits}))`));
    const tex = await latexOf(`evalf(qres,${settings.digits})`);
    return { ok: true, inputLatex, outputLatex: listBraces(tidyFloatLatex(tex), approx), text: approx };
  }
  return { ok: true, inputLatex, outputLatex: listBraces(await latexOf("qres"), exactText), text: exactText };
}

/** User-defined variable and function names, for the var key. */
export async function userVariables(): Promise<string[]> {
  await bootCalc();
  const out = await giacRaw("VARS()");
  return out
    .replace(/^\[|\]$/g, "")
    .split(",")
    .map((s) => s.trim())
    .filter((n) => n && !INTERNAL_NAMES.has(n));
}

/** Clear single-letter variables a–z (Actions ▸ Clear a–z). */
export async function clearAtoZ(): Promise<void> {
  await bootCalc();
  const vars = await userVariables();
  const single = vars.filter((v) => /^[a-z]$/.test(v));
  if (single.length) await giacRaw(`purge(${single.join(",")})`);
}
