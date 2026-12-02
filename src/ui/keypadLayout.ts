// The keypad, row by row, following the handheld's layout. Each key sends an
// action to press() in state/actions.ts; `alt` is the red ctrl label.
export type KeySpec = {
  id: string; // action sent on press
  label: string; // printed on the key ("glyph:pad" draws an icon)
  alt?: string; // red label above (ctrl function)
  dark?: boolean; // charcoal number/letter keys
  red?: boolean; // the ctrl key
  wide?: boolean;
};

/** A rocker: two keys sharing one pill. */
export type Rocker = [KeySpec, KeySpec];

export const NAV_LEFT: KeySpec[] = [
  { id: "esc", label: "esc", alt: "↶" },
  { id: "pad", label: "glyph:pad", alt: "save" },
  { id: "tab", label: "tab" },
];

export const NAV_RIGHT: KeySpec[] = [
  { id: "home", label: "glyph:home", alt: "off" },
  { id: "doc", label: "doc ▾", alt: "+page" },
  { id: "menu", label: "menu", alt: "≡" },
];

export const MOD_ROW: (KeySpec | null)[] = [
  { id: "ctrl", label: "ctrl", red: true },
  { id: "shift", label: "⇧shift", alt: "CAPS" },
  null,
  { id: "var", label: "var", alt: "sto→" },
  { id: "del", label: "del", alt: "clear" },
];

/** Four maths rows: left rocker, three dark keys, right rocker (or enter). */
export const MATH_ROWS: { left: Rocker; mid: KeySpec[]; right: Rocker | KeySpec }[] = [
  {
    left: [
      { id: "ins:=", label: "=", alt: "≠≥▸" },
      { id: "trig", label: "trig", alt: "?" },
    ],
    mid: [
      { id: "ins:7", label: "7", dark: true },
      { id: "ins:8", label: "8", dark: true },
      { id: "ins:9", label: "9", dark: true },
    ],
    right: [
      { id: "templates", label: "glyph:templates", alt: ":=" },
      { id: "catalog", label: "glyph:catalog", alt: "∞β°" },
    ],
  },
  {
    left: [
      { id: "ins:^", label: "^", alt: "ⁿ√x" },
      { id: "ins:^2", label: "x²", alt: "√" },
    ],
    mid: [
      { id: "ins:4", label: "4", dark: true },
      { id: "ins:5", label: "5", dark: true },
      { id: "ins:6", label: "6", dark: true },
    ],
    right: [
      { id: "ins:·", label: "×", alt: "◐" },
      { id: "ins:/", label: "÷", alt: "◑" },
    ],
  },
  {
    left: [
      { id: "ins:e^(", label: "eˣ", alt: "ln" },
      { id: "ins:10^(", label: "10ˣ", alt: "log" },
    ],
    mid: [
      { id: "ins:1", label: "1", dark: true },
      { id: "ins:2", label: "2", dark: true },
      { id: "ins:3", label: "3", dark: true },
    ],
    right: [
      { id: "ins:+", label: "+" },
      { id: "ins:-", label: "−" },
    ],
  },
  {
    left: [
      { id: "ins:(", label: "(", alt: "[ ]" },
      { id: "ins:)", label: ")", alt: "{ }" },
    ],
    mid: [
      { id: "ins:0", label: "0", dark: true },
      { id: "ins:.", label: ".", dark: true, alt: "capture" },
      { id: "neg", label: "(−)", dark: true, alt: "ans" },
    ],
    right: { id: "enter", label: "enter", alt: "≈", wide: true },
  },
];

const L = (c: string, dark = false): KeySpec => ({ id: "ins:" + c.toLowerCase(), label: c, dark });

export const ALPHA_ROWS: KeySpec[][] = [
  [{ id: "ins:ᴇ", label: "EE" }, ..."ABCDEFG".split("").map((c) => L(c)), { id: "punct", label: "?!▸" }],
  [{ id: "pi", label: "π▸" }, ..."HIJKLMN".split("").map((c) => L(c)), { id: "flag", label: "⚐" }],
  [{ id: "ins:,", label: "," }, ..."OPQRSTU".split("").map((c) => L(c)), { id: "ret", label: "↵" }],
  [L("V"), L("W"), L("X", true), L("Y", true), L("Z", true), { id: "ins: ", label: "␣", wide: true }],
];
