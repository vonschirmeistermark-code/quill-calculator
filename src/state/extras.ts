// Device functions behind the red ctrl labels that aren't tied to one app:
// off, contrast, screen capture, hint, and the touchpad pointer.
import { toPng } from "html-to-image";
import { getState, setState } from "./store";
import { APPS } from "./model";

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export function toast(message: string, ms = 1800) {
  clearTimeout(toastTimer);
  setState((s) => ({ ...s, toast: message }));
  toastTimer = setTimeout(() => setState((s) => ({ ...s, toast: null })), ms);
}

export const screenOff = () => setState((s) => ({ ...s, off: true, menu: null, pointer: { ...s.pointer, on: false } }));
export const wake = () => setState((s) => ({ ...s, off: false }));

export function changeContrast(d: number) {
  const c = Math.max(-4, Math.min(4, getState().contrast + d));
  setState((s) => ({ ...s, contrast: c }));
  toast(`Contrast ${c > 0 ? "+" : ""}${c}`, 900);
}

/** ctrl . : copy a picture of the screen to the clipboard (and save it if that fails). */
export async function captureScreen() {
  const el = document.querySelector<HTMLElement>(".screen");
  if (!el) return;
  try {
    const url = await toPng(el, { pixelRatio: 2, filter: (n) => !(n instanceof HTMLElement && n.classList.contains("screen-toast")) });
    try {
      const blob = await (await fetch(url)).blob();
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      toast("Screen copied to clipboard");
    } catch {
      const a = document.createElement("a");
      a.href = url;
      a.download = `Quill capture ${new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")}.png`;
      a.click();
      toast("Screen saved to Downloads");
    }
  } catch (e) {
    toast("Capture failed");
    console.error(e);
  }
}

const HINTS: Record<string, string> = {
  calculator:
    "Type an expression and press enter.\n÷ makes a fraction, ^ a power, ctrl x² a square root.\nctrl enter gives a decimal (≈). ▴ picks an earlier entry or answer, enter pastes it.\nctrl var stores (→), ctrl (−) is ans.",
  graphs: "Type f1(x)= and press enter to graph it.\nmenu ▸ Analyse Graph for zeros, min, max, intersections.\ntab moves between the entry line and the graph.",
  geometry: "menu ▸ Points & Lines / Shapes / Measurement picks a tool.\nUse the touchpad or mouse to click on the screen. esc ends a tool.",
  lists: "Name a column in the top row, then type values.\nenter moves down, arrows move between cells.\n= at the start of a cell makes a formula.",
  data: "Pick lists for the axes with menu ▸ Plot Properties.\nmenu ▸ Plot Type changes dot, box, histogram or scatter.",
  notes: "Type text freely. ctrl M (or templates) inserts a Maths Box,\nwhich shows its answer when you leave it.",
  python: "The Python app isn't built yet.",
};

/** ctrl trig ( ? ): help for whatever is on screen. */
export function hintText(app: string | null): string {
  if (!app) return "▴▾◂▸ move, enter or click opens.\nA Calculate · B Graph · 1 New · 2 Browse.\n⌘/ on the Mac keyboard lists every shortcut.";
  const name = APPS.find((a) => a.id === app)?.name ?? app;
  return `${name}\n\n${HINTS[app] ?? ""}\n\n⌘/ on the Mac keyboard lists every shortcut.`;
}

// ---- touchpad pointer ------------------------------------------------------

const SCREEN_W = 400;
const SCREEN_H = 300;
let hideTimer: ReturnType<typeof setTimeout> | undefined;

export function movePointer(dx: number, dy: number) {
  setState((s) => ({
    ...s,
    pointer: {
      x: Math.max(0, Math.min(SCREEN_W - 1, s.pointer.x + dx)),
      y: Math.max(0, Math.min(SCREEN_H - 1, s.pointer.y + dy)),
      on: true,
    },
  }));
  clearTimeout(hideTimer);
  hideTimer = setTimeout(hidePointer, 8000);
}

export function hidePointer() {
  if (getState().pointer.on) setState((s) => ({ ...s, pointer: { ...s.pointer, on: false } }));
}

/** Click whatever is under the touchpad pointer, as if with a mouse. */
export function pointerClick() {
  const screen = document.querySelector<HTMLElement>(".screen");
  if (!screen) return;
  const r = screen.getBoundingClientRect();
  const { x, y } = getState().pointer;
  const cx = r.left + (x * r.width) / SCREEN_W;
  const cy = r.top + (y * r.height) / SCREEN_H;
  const cursor = screen.querySelector<HTMLElement>(".tp-pointer");
  if (cursor) cursor.style.display = "none";
  const target = document.elementFromPoint(cx, cy);
  if (cursor) cursor.style.display = "";
  if (!target || !screen.contains(target)) return;
  const opts = { bubbles: true, cancelable: true, composed: true, clientX: cx, clientY: cy, button: 0, buttons: 1, pointerId: 99, isPrimary: true };
  target.dispatchEvent(new PointerEvent("pointerdown", opts));
  target.dispatchEvent(new MouseEvent("mousedown", opts));
  target.dispatchEvent(new PointerEvent("pointerup", { ...opts, buttons: 0 }));
  target.dispatchEvent(new MouseEvent("mouseup", { ...opts, buttons: 0 }));
  target.dispatchEvent(new MouseEvent("click", { ...opts, buttons: 0 }));
}
