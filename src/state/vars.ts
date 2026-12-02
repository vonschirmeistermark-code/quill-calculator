// Per-problem variables for apps. Apps call these instead of the engine directly
// so each problem (and the Scratchpad) sees only its own variables.
import { calculate, clearAtoZ, userVariables, type CalcResult, type CalcSettings } from "../engine/calc";
import { enterScope, readVars, type VarSet } from "../engine/scope";
import { getState, setState } from "./store";

const LS_SCRATCH_VARS = "quill.scratchVars";

let scratchVars: VarSet = (() => {
  try {
    return JSON.parse(localStorage.getItem(LS_SCRATCH_VARS) ?? "{}");
  } catch {
    return {};
  }
})();

/** Which variable set the screen is using: the Scratchpad's or the current problem's. */
function currentScope(): { key: string; vars: VarSet; save: (v: VarSet) => void } {
  const s = getState();
  if (s.view !== "scratch" && s.doc) {
    const doc = s.doc;
    const p = s.cur.p;
    return {
      key: `${doc.id}:${p}`,
      vars: doc.problemVars?.[p] ?? {},
      save: (v) =>
        setState((st) => {
          if (!st.doc || st.doc.id !== doc.id) return st;
          const old = st.doc.problemVars?.[p] ?? {};
          if (JSON.stringify(old) === JSON.stringify(v)) return st;
          const problemVars = st.doc.problems.map((_, i) => st.doc!.problemVars?.[i] ?? {});
          problemVars[p] = v;
          return { ...st, doc: { ...st.doc, problemVars, dirty: true } };
        }),
    };
  }
  return {
    key: "scratch",
    vars: scratchVars,
    save: (v) => {
      scratchVars = v;
      localStorage.setItem(LS_SCRATCH_VARS, JSON.stringify(v));
    },
  };
}

/** Run `fn` with the current problem's variables loaded, then store any changes. */
export async function inProblem<T>(fn: () => Promise<T>): Promise<T> {
  const scope = currentScope();
  await enterScope(scope.key, scope.vars);
  const result = await fn();
  scope.save(await readVars());
  return result;
}

/** Same as engine calculate(), but with the current problem's variables. */
export function evalInProblem(entry: string, settings: CalcSettings, forceApprox = false): Promise<CalcResult> {
  return inProblem(() => calculate(entry, settings, forceApprox));
}

/** Variable names for the var key, from the current problem. */
export function problemVariables(): Promise<string[]> {
  return inProblem(() => userVariables());
}

/** Actions ▸ Clear a–z, in the current problem only. */
export function clearAtoZInProblem(): Promise<void> {
  return inProblem(() => clearAtoZ());
}

/** The Scratchpad's variables (for "Save to Document"). */
export function getScratchVars(): VarSet {
  return { ...scratchVars };
}
