// The Calculator's 2D entry line: a MathLive math field driven by our keys.
import { MathfieldElement } from "mathlive";

let field: MathfieldElement | null = null;
let onChange: ((latex: string) => void) | null = null;

const SHADOW_STYLE = `
  :host { font-size: 17px; border: none !important; outline: none !important; box-shadow: none !important; }
  :host(:focus-within) { outline: none !important; }
  .ML__container { padding: 0 !important; }
  .ML__content { padding: 2px 0 !important; }
  .ML__container { min-height: 22px; }
  .ML__mathit, .ML__cmr, .ML__mathrm, .ML__text { font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif !important; font-style: normal !important; }
  .ML__frac-line { min-height: 2px !important; }
  .ML__virtual-keyboard-toggle, .ML__menu-toggle { display: none !important; }
`;

export function createField(parent: HTMLElement, initial: string, change: (latex: string) => void): MathfieldElement {
  MathfieldElement.soundsDirectory = null;
  MathfieldElement.fontsDirectory = null; // KaTeX fonts are already loaded by katex.css
  const mf = new MathfieldElement();
  mf.setAttribute("math-virtual-keyboard-policy", "manual");
  parent.appendChild(mf); // options can only be set once mounted
  mf.mathVirtualKeyboardPolicy = "manual";
  mf.menuItems = [];
  mf.smartFence = true;
  mf.smartSuperscript = true;
  mf.removeExtraneousParentheses = true;
  mf.value = initial;
  mf.addEventListener("input", () => onChange?.(mf.value));
  queueMicrotask(() => {
    const root = mf.shadowRoot;
    if (root && !root.querySelector("style[data-quill]")) {
      const st = document.createElement("style");
      st.dataset.quill = "1";
      st.textContent = SHADOW_STYLE;
      root.appendChild(st);
    }
  });
  field = mf;
  onChange = change;
  return mf;
}

export function releaseField(mf: MathfieldElement) {
  if (field === mf) {
    field = null;
    onChange = null;
  }
}

export const activeField = () => field;

function changed() {
  if (field && onChange) onChange(field.value);
}

/** Type characters as if from a keyboard (so / makes a fraction, ^ a power…). */
export function typeText(text: string) {
  if (!field) return;
  field.focus();
  for (const ch of text) {
    // ÷ on the handheld makes a stacked fraction, taking what's just before the caret as the top.
    if (ch === "/") field.insert("\\frac{#@}{#?}", { selectionMode: "placeholder", format: "latex" });
    else field.executeCommand(["typedText", ch]);
  }
  changed();
}

/** Insert LaTeX at the caret; #? marks boxes, and the caret goes to the first one. */
export function insertLatex(latex: string) {
  if (!field) return;
  field.focus();
  field.insert(latex, { insertionMode: "replaceSelection", selectionMode: latex.includes("#?") ? "placeholder" : "after", format: "latex" });
  changed();
}

export function command(cmd: string): boolean {
  if (!field) return false;
  field.focus();
  const before = field.position;
  field.executeCommand(cmd as never);
  changed();
  return field.position !== before;
}

/** Up/down move inside fractions and powers; false when already at the top/bottom. */
export function moveVertical(dir: "up" | "down"): boolean {
  if (!field) return false;
  const before = field.position;
  const beforeValue = field.value;
  field.executeCommand(dir === "up" ? "moveUp" : "moveDown");
  return field.position !== before || field.value !== beforeValue;
}

export function setValue(latex: string) {
  if (!field) return;
  field.value = latex;
  field.position = field.lastOffset;
  changed();
}

export function getValue(): string {
  return field?.value ?? "";
}

export function focusField() {
  field?.focus();
}
