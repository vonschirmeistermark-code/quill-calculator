// Variables shared within one problem, like the handheld.
//
// Giac has one global set of variables. Each problem (and the Scratchpad)
// keeps its own set as plain text, and before anything is evaluated the
// right set is swapped into Giac. After evaluating, the set is read back so
// it can be saved with the document.
import { giacRaw } from "./giac";
import { INTERNAL_NAMES } from "./prelude";
import { bootCalc } from "./calc";

/** name -> Giac definition text, e.g. { a: "3/4", f: "(x)->x^2+1" } */
export type VarSet = Record<string, string>;

let active: string | null = null;

/** Names of the user's variables currently in Giac. */
async function giacUserNames(): Promise<string[]> {
  const out = await giacRaw("VARS()");
  return out
    .replace(/^\[|\]$/g, "")
    .split(",")
    .map((s) => s.trim())
    .filter((n) => n && !INTERNAL_NAMES.has(n));
}

/** Turn Giac's string(x) answer back into source text. */
function unstring(out: string): string {
  let t = out.trim();
  if (t.startsWith('"') && t.endsWith('"')) t = t.slice(1, -1);
  return t.replace(/""/g, '"').trim();
}

/** Read every user variable out of Giac. */
export async function readVars(): Promise<VarSet> {
  await bootCalc();
  const vars: VarSet = {};
  for (const name of await giacUserNames()) {
    const out = await giacRaw(`string(${name})`);
    if (!out.startsWith("GIAC_ERROR")) vars[name] = unstring(out);
  }
  return vars;
}

/**
 * Make `key`'s variables the ones Giac sees. `vars` is that scope's saved set;
 * it is only loaded when switching from another scope (or when `force`).
 */
export async function enterScope(key: string, vars: VarSet, force = false): Promise<void> {
  if (active === key && !force) return;
  await bootCalc();
  const names = await giacUserNames();
  if (names.length) await giacRaw(`purge(${names.join(",")})`);
  await giacRaw("qans:=0");
  for (const [name, text] of Object.entries(vars)) {
    if (!/^[A-Za-z_Ͱ-Ͽ][\wͰ-Ͽ]*$/.test(name) || INTERNAL_NAMES.has(name)) continue;
    await giacRaw(`${name}:=${text}`);
  }
  active = key;
}

/** Forget which scope is loaded, so the next enterScope reloads (after opening a file). */
export function resetScope() {
  active = null;
}

export function activeScope(): string | null {
  return active;
}
