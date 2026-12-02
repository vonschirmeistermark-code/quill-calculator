import { press } from "../state/actions";

// The Mac keyboard as a second keypad. ⌘ or ctrl stands in for the ctrl key.
const NAMED: Record<string, string> = {
  Enter: "enter",
  Escape: "esc",
  Tab: "tab",
  Backspace: "del",
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
};

const CHAR: Record<string, string> = { "*": "·", "×": "·", "÷": "/" };

export function installKeyboard() {
  window.addEventListener("keydown", (e) => {
    const mod = e.metaKey || e.ctrlKey;
    if (mod && ["c", "v", "x", "q", "w", "r"].includes(e.key.toLowerCase()) && !e.shiftKey) return; // leave system shortcuts
    let id: string | null = null;
    if (mod) {
      const k = e.key.toLowerCase();
      id =
        { m: "menu", d: "doc", h: "home", s: "save", i: "+page", enter: "approx", backspace: "clear", p: "pad", o: "open", n: "new", z: e.shiftKey ? "redo" : "undo", y: "redo" }[k] ??
        { ArrowLeft: "pageprev", ArrowRight: "pagenext", ArrowUp: "sorter" }[e.key] ??
        null;
      if (!id) return;
    } else if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      id = e.key === "ArrowLeft" ? "pageprev" : "pagenext";
    } else if (NAMED[e.key]) {
      id = NAMED[e.key];
      if (e.key === "Tab" && e.shiftKey) {
        e.preventDefault();
        press("tab", { shift: true });
        return;
      }
    } else if (e.key === "F1") id = "home";
    else if (e.key.length === 1) {
      const ch = CHAR[e.key] ?? e.key;
      id = "ins:" + ch;
      e.preventDefault();
      press(id, { ctrl: false, shift: false });
      return;
    }
    if (!id) return;
    e.preventDefault();
    press(id, { ctrl: false });
  });
}
