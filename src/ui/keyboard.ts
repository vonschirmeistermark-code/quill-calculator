import { press, showDialog } from "../state/actions";

// The Mac keyboard as a second keypad.
//  - Typing digits, letters and operators works everywhere (Home, menus, apps, dialogs).
//  - ⌘ shortcuts give the handheld's special keys (menu, doc, home…).
//  - ⌥ (Option) + a key gives that key's red ctrl function, like pressing ctrl first.

const NAMED: Record<string, string> = {
  Enter: "enter",
  Escape: "esc",
  Tab: "tab",
  Backspace: "del",
  Delete: "del",
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
};

const CHAR: Record<string, string> = { "*": "·", "×": "·", "÷": "/", "−": "-", "√": "√(" };

/** Maths symbols the Mac types with Option (⌥P π, ⌥V √, ⌥, ≤, ⌥. ≥, ⌥= ≠, ⌥5 ∞, ⌥⇧8 °) are typed as is. */
const OPTION_SYMBOLS = new Set(["π", "√", "≤", "≥", "≠", "∞", "°", "÷"]);

/** ⌘ + key → handheld action. */
const CMD: Record<string, string> = {
  m: "menu",
  d: "doc",
  h: "home",
  s: "save",
  i: "+page",
  p: "pad",
  o: "open",
  n: "new",
  y: "redo",
  t: "trig",
  k: "catalog",
  j: "templates",
  l: "var",
  e: "ins:ᴇ",
  enter: "approx",
  backspace: "clear",
  b: "big",
  "/": "help",
  "?": "help",
};

/** The character a key makes without Option (Option changes e.key on a Mac). */
function plainChar(e: KeyboardEvent): string | null {
  const c = e.code;
  if (c.startsWith("Key")) return c.slice(3).toLowerCase();
  if (c.startsWith("Digit")) {
    const d = c.slice(5);
    if (!e.shiftKey) return d;
    return { "6": "^", "8": "·", "9": "(", "0": ")" }[d] ?? null;
  }
  const map: Record<string, [string, string]> = {
    Minus: ["-", "-"],
    Equal: ["=", "+"],
    Period: [".", "."],
    Slash: ["/", "/"],
    Comma: [",", ","],
  };
  return map[c] ? map[c][e.shiftKey ? 1 : 0] : null;
}

export const KEYBOARD_HELP = `Type numbers, letters and + - * / ^ ( ) = directly.
Return: enter    ⌘Return: ≈ (approximate)
Esc: esc    Tab: tab    Delete: del    ⌘Delete: clear
Arrows: move    ⌥← ⌥→ or ⌘← ⌘→: previous / next page
⌘M menu   ⌘D doc   ⌘H or F1 home   ⌘P scratchpad
⌘T trig   ⌘K catalog   ⌘J templates   ⌘L var   ⌘E EE
⌘S save   ⌘O open   ⌘N new   ⌘I insert page   ⌘↑ page sorter
⌘Z undo   ⌘⇧Z or ⌘Y redo
Mac symbols work: ⌥P π, ⌥V √, ⌥, ≤, ⌥. ≥, ⌥= ≠, ⌥5 ∞\n⌥ + other keys: that key's red ctrl function, e.g. ⌥^ is ⁿ√, ⌥2 is √, ⌥( is [ ], ⌥- is ans, ⌥L is sto→
Shift+letter: capital letter
⌥T hint   ⌥M context menu   ⌥H screen off   ⌥K symbols   ⌥J :=
⌘B bigger screen   ⌘⇧C copy a picture of the screen`;

function showHelp() {
  showDialog({ kind: "error", title: "Keyboard shortcuts", message: KEYBOARD_HELP });
}

export function installKeyboard() {
  // Capture phase, so our keys reach the app before the maths field handles them itself.
  window.addEventListener(
    "keydown",
    (e) => {
      handleKey(e);
      if (e.defaultPrevented) e.stopPropagation();
    },
    true,
  );
}

function handleKey(e: KeyboardEvent) {
  {
    if (e.isComposing) return;
    const cmd = e.metaKey || e.ctrlKey;
    const k = e.key.toLowerCase();
    // leave copy/paste/quit/close/reload/minimise to the system
    if (cmd && ["c", "v", "x", "q", "w", "r", "a"].includes(k) && !e.shiftKey) return;

    if (cmd) {
      let id: string | null = CMD[k] ?? null;
      if (k === "z") id = e.shiftKey ? "redo" : "undo";
      if (k === "c" && e.shiftKey) id = "capture";
      if (e.key === "ArrowLeft") id = "pageprev";
      if (e.key === "ArrowRight") id = "pagenext";
      if (e.key === "ArrowUp") id = "sorter";
      if (!id) return;
      e.preventDefault();
      if (id === "help") return showHelp();
      return press(id, { ctrl: false, shift: false });
    }

    if (e.altKey && OPTION_SYMBOLS.has(e.key)) {
      e.preventDefault();
      return press("ins:" + (CHAR[e.key] ?? e.key), { ctrl: false, shift: false });
    }
    if (e.altKey) {
      e.preventDefault();
      if (e.key === "ArrowLeft") return press("pageprev", { ctrl: false });
      if (e.key === "ArrowRight") return press("pagenext", { ctrl: false });
      if (NAMED[e.key]) return press(NAMED[e.key], { ctrl: true, shift: false });
      const ch = plainChar(e);
      if (ch === "-") return press("neg", { ctrl: true, shift: false }); // ⌥- = ans
      if (ch === "l") return press("var", { ctrl: true, shift: false }); // ⌥L = sto→
      if (ch === "2") return press("ins:^2", { ctrl: true, shift: false }); // ⌥2 = √
      // ⌥ + a ⌘ letter = that key's ctrl function: ⌥T hint, ⌥M context menu, ⌥H off, ⌥J :=, ⌥K symbols, ⌥D +page
      const viaCmd = ch && { t: "trig", m: "menu", h: "home", j: "templates", k: "catalog", d: "doc", p: "pad" }[ch];
      if (viaCmd) return press(viaCmd, { ctrl: true, shift: false });
      if (ch) return press("ins:" + ch, { ctrl: true, shift: false });
      return;
    }

    if (e.key === "F1") {
      e.preventDefault();
      return press("home", { ctrl: false });
    }
    if (NAMED[e.key]) {
      e.preventDefault();
      return press(NAMED[e.key], { ctrl: false, shift: e.shiftKey && e.key === "Tab" });
    }
    if (e.key.length === 1) {
      e.preventDefault();
      return press("ins:" + (CHAR[e.key] ?? e.key), { ctrl: false, shift: false });
    }
  }
}
