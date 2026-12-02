import { clearAtoZInProblem as clearAtoZ, evalInProblem as calculate, problemVariables as userVariables } from "../../state/vars";
import { type CalcState, type MenuItem, uid } from "../../state/model";
import { currentPage, getState, setState, updatePageState } from "../../state/store";
import { openMenu, showDialog, showError } from "../../state/actions";

function calc(): CalcState | null {
  const p = currentPage();
  return p?.app === "calculator" ? (p.state as CalcState) : null;
}

function setCalc(fn: (c: CalcState) => CalcState) {
  if (calc()) updatePageState(fn);
}

/** Put text at the cursor. Text ending in "(" or "()" leaves the cursor inside. */
export function insertText(text: string) {
  setCalc((c) => {
    const entry = c.entry.slice(0, c.cursor) + text + c.entry.slice(c.cursor);
    return { ...c, entry, cursor: c.cursor + text.length, sel: null };
  });
}

/** Insert a template such as "nCr(□,□)": the cursor goes to the first box. */
export function insertTemplate(t: string) {
  const first = t.indexOf("□");
  const clean = t.replace(/□/g, "");
  if (first < 0) return insertText(t);
  setCalc((c) => {
    const entry = c.entry.slice(0, c.cursor) + clean + c.entry.slice(c.cursor);
    return { ...c, entry, cursor: c.cursor + first, sel: null };
  });
}

async function run(forceApprox: boolean) {
  const c = calc();
  const s = getState();
  if (!c || s.busy) return;
  const input = c.entry.trim();
  if (!input) return;
  setState((st) => ({ ...st, busy: true }));
  try {
    const r = await calculate(input, s.settings, forceApprox);
    if (!r.ok) {
      setState((st) => ({ ...st, busy: false }));
      showError(r.error);
      return;
    }
    setCalc((cc) => ({
      ...cc,
      history: [...cc.history, { id: uid(), input, inputLatex: r.inputLatex, outputLatex: r.outputLatex, text: r.text }],
      entry: "",
      cursor: 0,
      sel: null,
    }));
  } catch (e) {
    showError(String(e));
  } finally {
    setState((st) => ({ ...st, busy: false }));
  }
}

export function calcKey(key: string) {
  const c = calc();
  if (!c) return;
  if (key.startsWith("ins:")) return insertText(key.slice(4));
  switch (key) {
    case "enter":
      if (c.sel !== null) {
        const item = c.history[c.sel >> 1];
        const text = c.sel % 2 === 0 ? item.input : (item.text ?? "");
        return setCalc((cc) => ({ ...cc, sel: null })), insertText(text);
      }
      return void run(false);
    case "approx":
      return void run(true);
    case "left":
      return setCalc((cc) => ({ ...cc, cursor: Math.max(0, cc.cursor - 1), sel: null }));
    case "right":
      return setCalc((cc) => ({ ...cc, cursor: Math.min(cc.entry.length, cc.cursor + 1), sel: null }));
    case "up": {
      const max = c.history.length * 2 - 1;
      if (max < 0) return;
      return setCalc((cc) => ({ ...cc, sel: cc.sel === null ? max : Math.max(0, cc.sel - 1) }));
    }
    case "down":
      return setCalc((cc) => ({
        ...cc,
        sel: cc.sel === null || cc.sel >= cc.history.length * 2 - 1 ? null : cc.sel + 1,
      }));
    case "esc":
      return setCalc((cc) => ({ ...cc, sel: null }));
    case "del":
      if (c.sel !== null) return;
      return setCalc((cc) =>
        cc.cursor === 0
          ? cc
          : { ...cc, entry: cc.entry.slice(0, cc.cursor - 1) + cc.entry.slice(cc.cursor), cursor: cc.cursor - 1 },
      );
    case "clear":
      return setCalc((cc) => ({ ...cc, entry: "", cursor: 0, sel: null }));
    case "trig":
      return openMenu(trigMenu());
    case "templates":
      return openMenu(templatesMenu());
    case "catalog":
      return openMenu(catalogMenu());
    case "relations":
      return openMenu(["≠", "≥", ">", "≤", "<"].map((r) => ({ label: r, run: () => insertText(r) })));
    case "symbols":
      return openMenu(["∞", "°", "π", "→", "≈", "!", "%", "|"].map((r) => ({ label: r, run: () => insertText(r) })));
    case "neg":
      return insertText("-");
    case "pi":
      return insertText("π");
    case "punct":
      return openMenu(["?", "!", "$", "°", "'", "%", '"', ":", ";", "_", "\\", "#"].map((r) => ({ label: r, run: () => insertText(r) })));
    case "var":
      return void varMenu();
    case "tab":
      return;
  }
}

async function varMenu() {
  const vars = await userVariables();
  if (!vars.length) return showError("No variables are defined.", "Variables");
  openMenu(vars.map((v) => ({ label: v, run: () => insertText(v) })));
}

/**
 * A menu item that opens a form like the handheld's wizards (Normal Cdf…),
 * then pastes the finished call, e.g. normCdf(-1,1,0,1).
 */
const wizard = (label: string, title: string, name: string, fields: [string, string][]): MenuItem => ({
  label,
  run: () =>
    showDialog({
      kind: "form",
      title,
      field: 0,
      fields: fields.map(([l, v]) => ({ label: l, value: v })),
      onOk: (vals) => {
        while (vals.length && vals[vals.length - 1] === "") vals.pop();
        insertText(`${name}(${vals.join(",")})`);
      },
    }),
});

const fn = (label: string, template: string, disabled = false): MenuItem => ({
  label,
  run: () => insertTemplate(template),
  disabled,
});

function trigMenu(): MenuItem[] {
  return ["sin", "cos", "tan", "sin⁻¹", "cos⁻¹", "tan⁻¹", "csc", "sec", "cot"].map((t) => {
    const giac = { "sin⁻¹": "asin", "cos⁻¹": "acos", "tan⁻¹": "atan" }[t] ?? t;
    return fn(t, `${giac}(□)`);
  });
}

function templatesMenu(): MenuItem[] {
  return [
    fn("Fraction  □/□", "(□)/()"),
    fn("Exponent  □^□", "^(□)"),
    fn("Square root  √□", "√(□)"),
    fn("Nth root", "root(□,)"),
    fn("Absolute value  |□|", "abs(□)"),
    fn("Matrix 2×2", "[[□,],[,]]"),
    fn("Sum  Σ", "sum(□,k,1,)"),
    fn("Product  Π", "product(□,k,1,)"),
    fn("Derivative at a point", "nDeriv(□,x=)"),
    fn("Integral (numeric)", "nInt(□,x,,)"),
  ];
}

const CATALOG = [
  "abs(", "approx(", "binomCdf(", "binomPdf(", "ceiling(", "comb(", "cos(", "det(", "exact(", "factor(",
  "floor(", "fMax(", "fMin(", "gcd(", "getDenom(", "getNum(", "iPart(", "fPart(", "invNorm(", "lcm(",
  "ln(", "log(", "max(", "mean(", "median(", "min(", "mod(", "nCr(", "nDeriv(", "nInt(", "normCdf(",
  "normPdf(", "nPr(", "nSolve(", "poissCdf(", "poissPdf(", "polyRoots(", "propFrac(", "rand(", "randInt(",
  "randNorm(", "remain(", "root(", "round(", "sin(", "sqrt(", "stDevPop(", "stDevSamp(", "sum(", "tan(",
  "varSamp(",
];

function catalogMenu(): MenuItem[] {
  return CATALOG.map((f) => ({ label: f, run: () => insertText(f) }));
}

const later: MenuItem[] = [{ label: "Coming in a later phase", disabled: true }];

function distributions(): MenuItem[] {
  return [
    wizard("Normal Pdf…", "Normal Pdf", "normPdf", [["X Value:", ""], ["μ:", "0"], ["σ:", "1"]]),
    wizard("Normal Cdf…", "Normal Cdf", "normCdf", [["Lower Bound:", "-1ᴇ99"], ["Upper Bound:", ""], ["μ:", "0"], ["σ:", "1"]]),
    wizard("Inverse Normal…", "Inverse Normal", "invNorm", [["Area:", ""], ["μ:", "0"], ["σ:", "1"]]),
    wizard("Binomial Pdf…", "Binomial Pdf", "binomPdf", [["Num Trials, n:", ""], ["Prob Success, p:", ""], ["X Value:", ""]]),
    wizard("Binomial Cdf…", "Binomial Cdf", "binomCdf", [["Num Trials, n:", ""], ["Prob Success, p:", ""], ["Lower Bound:", "0"], ["Upper Bound:", ""]]),
    wizard("Poisson Pdf…", "Poisson Pdf", "poissPdf", [["λ:", ""], ["X Value:", ""]]),
    wizard("Poisson Cdf…", "Poisson Cdf", "poissCdf", [["λ:", ""], ["Lower Bound:", "0"], ["Upper Bound:", ""]]),
  ];
}

// ---- the Calculator's menu key (from the handheld's Scratchpad menus) ----

export function calculatorMenu(): MenuItem[] {
  const cas = getState().settings.cas;
  return [
    {
      label: "Actions",
      icon: "actions",
      sub: [
        fn("Define", "Define □"),
        { label: "Recall Definition", disabled: true },
        fn("Delete Variable", "DelVar □"),
        { label: "Clear a–z…", run: () => void clearAtoZ() },
        { label: "Clear History", run: () => setCalc((c) => ({ ...c, history: [], sel: null })) },
        { label: "Insert Comment", disabled: true },
        { label: "Library", disabled: true, sub: [] },
        { label: "Lock", disabled: true, sub: [] },
      ],
    },
    {
      label: "Number",
      icon: "number",
      sub: [
        fn("Convert to Decimal", "approx(□)"),
        fn("Approximate to Fraction", "exact(□)"),
        fn("Factor", "factor(□)"),
        fn("Least Common Multiple", "lcm(□,)"),
        fn("Highest Common Factor", "gcd(□,)"),
        fn("Remainder", "remain(□,)"),
        {
          label: "Fraction Tools",
          sub: [fn("Proper Fraction", "propFrac(□)"), fn("Get Numerator", "getNum(□)"), fn("Get Denominator", "getDenom(□)")],
        },
        {
          label: "Number Tools",
          sub: [
            fn("Round", "round(□,)"),
            fn("Integer Part", "iPart(□)"),
            fn("Fractional Part", "fPart(□)"),
            fn("Sign", "sign(□)"),
            fn("Modulo", "mod(□,)"),
            fn("Floor", "floor(□)"),
            fn("Ceiling", "ceiling(□)"),
          ],
        },
        {
          label: "Complex Number Tools",
          sub: [
            fn("Complex Conjugate", "conj(□)"),
            fn("Real Part", "real(□)"),
            fn("Imaginary Part", "imag(□)"),
            fn("Polar Angle", "angle(□)"),
            fn("Magnitude", "abs(□)"),
          ],
        },
      ],
    },
    {
      label: "Algebra",
      icon: "algebra",
      sub: [
        fn("Numerical Solve", "nSolve(□,x)"),
        fn("Solve System of Linear Equations…", "linsolve([□,],[x,y])"),
        {
          label: "Polynomial Tools",
          sub: [
            fn("Find Roots of Polynomial…", "polyRoots(□,x)"),
            fn("Real Roots of Polynomial", "polyRoots(□,x)"),
            fn("Complex Roots of Polynomial", "cPolyRoots(□,x)"),
          ],
        },
        ...(cas ? [fn("Solve", "solve(□,x)"), fn("Factor", "factor(□)"), fn("Expand", "expand(□)")] : []),
      ],
    },
    {
      label: "Calculus",
      icon: "calculus",
      sub: [
        wizard("Numerical Derivative at a Point…", "Numerical Derivative at a Point", "nDeriv", [["Expression:", ""], ["Variable = Value:", "x="]]),
        fn("Numerical Integral", "nInt(□,x,,)"),
        fn("Sum", "sum(□,k,1,)"),
        fn("Product", "product(□,k,1,)"),
        fn("Numerical Function Minimum", "fMin(□,x)"),
        fn("Numerical Function Maximum", "fMax(□,x)"),
        ...(cas ? [fn("Derivative", "diff(□,x)"), fn("Integral", "integrate(□,x)"), fn("Limit", "limit(□,x,)")] : []),
      ],
    },
    {
      label: "Probability",
      icon: "probability",
      sub: [
        { label: "Factorial (!)", run: () => insertText("!") },
        fn("Permutations", "nPr(□,)"),
        fn("Combinations", "nCr(□,)"),
        { label: "Random", sub: [fn("Number", "rand(□)"), fn("Integer", "randInt(□,)"), fn("Normal", "randNorm(□,)")] },
        { label: "Distributions", sub: distributions() },
      ],
    },
    {
      label: "Statistics",
      icon: "statistics",
      sub: [
        { label: "Stat Calculations", sub: later },
        { label: "Stat Results", disabled: true },
        {
          label: "List Maths",
          sub: [
            fn("Minimum", "min(□)"),
            fn("Maximum", "max(□)"),
            fn("Mean", "mean(□)"),
            fn("Median", "median(□)"),
            fn("Sum of Elements", "sum(□)"),
            fn("Product of Elements", "product(□)"),
            fn("Sample Standard Deviation", "stDevSamp(□)"),
            fn("Population Standard Deviation", "stDevPop(□)"),
            fn("Sample Variance", "varSamp(□)"),
            fn("Population Variance", "varPop(□)"),
          ],
        },
        {
          label: "List Operations",
          sub: [
            fn("Sort Ascending", "sort(□)"),
            fn("Sort Descending", "revlist(sort(□))"),
            fn("Cumulative Sum List", "cumSum(□)"),
            fn("Sequence", "seq(□,k,1,)"),
            fn("Dimension", "dim(□)"),
          ],
        },
        { label: "Distributions", sub: distributions() },
        { label: "Confidence Intervals", sub: later },
        { label: "Stat Tests", sub: later },
      ],
    },
    {
      label: "Matrix & Vector",
      icon: "matrix",
      sub: [
        {
          label: "Create",
          sub: [fn("Matrix 2×2", "[[□,],[,]]"), fn("Identity", "identity(□)"), fn("Random Matrix", "randMat(□,)"), fn("Diagonal", "diag(□)")],
        },
        fn("Transpose", "transpose(□)"),
        fn("Determinant", "det(□)"),
        fn("Row-Echelon Form", "ref(□)"),
        fn("Reduced Row-Echelon Form", "rref(□)"),
        fn("Simultaneous", "simult(□,)"),
        { label: "Norms", sub: [fn("Norm", "norm(□)"), fn("Row Norm", "rowNorm(□)"), fn("Column Norm", "colNorm(□)")] },
        { label: "Dimensions", sub: [fn("Dimensions", "dim(□)"), fn("Row Dimension", "rowDim(□)"), fn("Column Dimension", "colDim(□)")] },
        { label: "Row Operations", sub: later },
        { label: "Element Operations", sub: later },
        fn("Inverse", "(□)^-1"),
      ],
    },
    {
      label: "Finance",
      icon: "finance",
      sub: [
        { label: "Finance Solver…", disabled: true },
        { label: "TVM Functions", sub: later },
        { label: "Amortisation", sub: later },
        { label: "Cash Flows", sub: later },
        { label: "Interest Conversion", sub: later },
        { label: "Days between Dates", sub: later },
      ],
    },
  ];
}
