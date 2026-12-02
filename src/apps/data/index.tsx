import type { AppModule } from "../types";
import type { MenuItem } from "../../state/model";
import { currentPage, getState, updatePageState, useAppState } from "../../state/store";
import { openMenu, showDialog, showError } from "../../state/actions";
import type { ListsState } from "../lists/model";
import { fmt6, linReg, nums, oneVar } from "../lists/stats";
import "./data.css";

type PlotType = "dot" | "box" | "hist" | "scatter";
export type DataState = { x: string | null; y: string | null; type: PlotType; reg: boolean; bins: number };

const newData = (): DataState => ({ x: null, y: null, type: "dot", reg: false, bins: 0 });
const set = (fn: (s: DataState) => DataState) => updatePageState<DataState>(fn);
const st = () => currentPage()?.state as DataState;

/** Named lists from the Lists & Spreadsheet pages in this problem (or the Scratchpad). */
function namedLists(s = getState()): Record<string, number[]> {
  const pages = s.view === "scratch" ? s.scratch.pages : s.doc ? (s.doc.problems[s.cur.p] ?? []) : [];
  const out: Record<string, number[]> = {};
  for (const p of pages) {
    if (p.app !== "lists") continue;
    for (const c of (p.state as ListsState).cols) if (c.name) out[c.name] = nums(c.cells);
  }
  return out;
}

function chooseVar(axis: "x" | "y") {
  const names = Object.keys(namedLists());
  if (!names.length) return showError("No lists in this problem. Add a Lists & Spreadsheet page and name a column.", "Data & Statistics");
  openMenu([
    ...names.map((n) => ({
      label: n,
      run: () =>
        set((s) => {
          const next = { ...s, [axis]: n };
          if (next.x && next.y) next.type = "scatter";
          else if (next.type === "scatter") next.type = "dot";
          return next;
        }),
    })),
    ...(axis === "y" ? [{ label: "Remove Y Variable", run: () => set((s) => ({ ...s, y: null, type: s.type === "scatter" ? "dot" : s.type })) }] : []),
  ]);
}

function dataKey(key: string) {
  const s = st();
  if (!s) return;
  if (key === "enter" || key === "click" || key === "tab") return chooseVar(!s.x || key !== "tab" ? "x" : "y");
  if (key === "ins:y" || key === "ins:Y") return chooseVar("y");
  if (key === "ins:x" || key === "ins:X") return chooseVar("x");
}

function stats(): MenuItem {
  return {
    label: "Show Summary Statistics",
    run: () => {
      const s = st();
      const L = namedLists();
      if (!s.x || !L[s.x]) return showError("Add an X variable first.");
      try {
        const r = oneVar(L[s.x]);
        showDialog({
          kind: "error",
          title: `One-Var ${s.x}`,
          message: Object.entries(r)
            .map(([k, v]) => `${k} = ${fmt6(v)}`)
            .join("\n"),
        });
      } catch (e) {
        showError(String((e as Error).message));
      }
    },
  };
}

function dataMenu(): MenuItem[] {
  const s = st();
  const plot = (label: string, type: PlotType, needY = false): MenuItem => ({
    label,
    disabled: needY ? !s.y : !!s.y,
    run: () => set((d) => ({ ...d, type })),
  });
  return [
    {
      label: "Plot Type",
      icon: "statistics",
      sub: [plot("Dot Plot", "dot"), plot("Box Plot", "box"), plot("Histogram", "hist"), plot("Scatter Plot", "scatter", true)],
    },
    {
      label: "Plot Properties",
      icon: "settings",
      sub: [
        { label: "Add X Variable", run: () => chooseVar("x") },
        { label: "Add Y Variable", run: () => chooseVar("y") },
        {
          label: "Histogram Bin Settings…",
          run: () =>
            showDialog({
              kind: "form",
              title: "Bin Settings",
              field: 0,
              fields: [{ label: "Width (blank = auto):", value: s.bins ? String(s.bins) : "" }],
              onOk: ([w]) => set((d) => ({ ...d, bins: Number(w) > 0 ? Number(w) : 0 })),
            }),
        },
      ],
    },
    { label: "Actions", icon: "actions", sub: [{ label: "Clear Plot", run: () => set(() => newData()) }] },
    {
      label: "Analyse",
      icon: "analyse",
      sub: [
        { label: s.reg ? "Hide Linear (mx+b)" : "Show Linear (mx+b)", disabled: s.type !== "scatter", run: () => set((d) => ({ ...d, reg: !d.reg })) },
        stats(),
      ],
    },
    { label: "Window/Zoom", icon: "zoom", sub: [{ label: "Zoom - Data", run: () => set((d) => ({ ...d })) }] },
  ];
}

// ---- drawing ---------------------------------------------------------------

const W = 400;
const H = 276;
const PAD = { l: 34, r: 10, t: 12, b: 34 };

function niceRange(lo: number, hi: number): [number, number] {
  if (lo === hi) return [lo - 1, hi + 1];
  const pad = (hi - lo) * 0.08;
  return [lo - pad, hi + pad];
}

function Axis({ lo, hi, horizontal }: { lo: number; hi: number; horizontal: boolean }) {
  const labels = [lo, hi].map(fmt6);
  return horizontal ? (
    <g className="d-axis">
      <line x1={PAD.l} y1={H - PAD.b} x2={W - PAD.r} y2={H - PAD.b} />
      <text x={PAD.l} y={H - PAD.b + 13}>{labels[0]}</text>
      <text x={W - PAD.r} y={H - PAD.b + 13} textAnchor="end">{labels[1]}</text>
    </g>
  ) : (
    <g className="d-axis">
      <line x1={PAD.l} y1={PAD.t} x2={PAD.l} y2={H - PAD.b} />
      <text x={PAD.l - 3} y={H - PAD.b} textAnchor="end">{labels[0]}</text>
      <text x={PAD.l - 3} y={PAD.t + 8} textAnchor="end">{labels[1]}</text>
    </g>
  );
}

function Plot({ s, L }: { s: DataState; L: Record<string, number[]> }) {
  const xs = s.x ? (L[s.x] ?? []) : [];
  if (!xs.length) return null;
  const [x0, x1] = niceRange(Math.min(...xs), Math.max(...xs));
  const px = (v: number) => PAD.l + ((v - x0) / (x1 - x0)) * (W - PAD.l - PAD.r);
  const base = H - PAD.b;

  if (s.type === "scatter" && s.y) {
    const ys = L[s.y] ?? [];
    const n = Math.min(xs.length, ys.length);
    const [y0, y1] = niceRange(Math.min(...ys), Math.max(...ys));
    const py = (v: number) => base - ((v - y0) / (y1 - y0)) * (base - PAD.t);
    let reg = null;
    if (s.reg && n >= 2) {
      const r = linReg(xs, ys);
      reg = (
        <g>
          <line className="d-reg" x1={px(x0)} y1={py(r.m * x0 + r.b)} x2={px(x1)} y2={py(r.m * x1 + r.b)} />
          <text className="d-reglabel" x={W - PAD.r} y={PAD.t + 10} textAnchor="end">
            {`y=${fmt6(r.m)}·x+${fmt6(r.b)}  r²=${fmt6(r.r2)}`}
          </text>
        </g>
      );
    }
    return (
      <g>
        <Axis lo={x0} hi={x1} horizontal />
        <Axis lo={y0} hi={y1} horizontal={false} />
        {Array.from({ length: n }, (_, i) => <circle key={i} className="d-pt" cx={px(xs[i])} cy={py(ys[i])} r={3.2} />)}
        {reg}
      </g>
    );
  }

  if (s.type === "box") {
    const r = oneVar(xs);
    const mid = (base + PAD.t) / 2;
    const h = 40;
    return (
      <g>
        <Axis lo={x0} hi={x1} horizontal />
        <line className="d-box" x1={px(r.MinX)} y1={mid} x2={px(r.Q1X)} y2={mid} />
        <line className="d-box" x1={px(r.Q3X)} y1={mid} x2={px(r.MaxX)} y2={mid} />
        <rect className="d-boxfill" x={px(r.Q1X)} y={mid - h / 2} width={px(r.Q3X) - px(r.Q1X)} height={h} />
        <line className="d-box" x1={px(r.MedianX)} y1={mid - h / 2} x2={px(r.MedianX)} y2={mid + h / 2} />
        {(["MinX", "Q1X", "MedianX", "Q3X", "MaxX"] as const).map((k, i) => (
          <text key={k} className="d-small" x={px(r[k])} y={mid + h / 2 + 12 + (i % 2) * 11} textAnchor="middle">
            {fmt6(r[k])}
          </text>
        ))}
      </g>
    );
  }

  if (s.type === "hist") {
    const lo = Math.min(...xs);
    const hi = Math.max(...xs);
    const width = s.bins || (hi - lo) / Math.max(1, Math.ceil(Math.sqrt(xs.length))) || 1;
    const count = Math.max(1, Math.ceil((hi - lo) / width + 1e-9) + (Number.isInteger((hi - lo) / width) ? 1 : 0));
    const freq = new Array(count).fill(0);
    for (const v of xs) freq[Math.min(count - 1, Math.floor((v - lo) / width))]++;
    const fmax = Math.max(...freq);
    const hx0 = lo;
    const hx1 = lo + count * width;
    const hpx = (v: number) => PAD.l + ((v - hx0) / (hx1 - hx0)) * (W - PAD.l - PAD.r);
    return (
      <g>
        <Axis lo={hx0} hi={hx1} horizontal />
        <Axis lo={0} hi={fmax} horizontal={false} />
        {freq.map((f, i) => (
          <rect key={i} className="d-bar" x={hpx(hx0 + i * width)} width={hpx(hx0 + (i + 1) * width) - hpx(hx0 + i * width)} y={base - (f / fmax) * (base - PAD.t)} height={(f / fmax) * (base - PAD.t)} />
        ))}
      </g>
    );
  }

  // dot plot: stack equal values
  const counts = new Map<number, number>();
  return (
    <g>
      <Axis lo={x0} hi={x1} horizontal />
      {xs.map((v, i) => {
        const k = counts.get(v) ?? 0;
        counts.set(v, k + 1);
        return <circle key={i} className="d-pt" cx={px(v)} cy={base - 6 - k * 8} r={3.2} />;
      })}
    </g>
  );
}

function DataView({ page }: { page: { state: DataState } }) {
  useAppState(); // redraw when lists change
  const s = page.state;
  const L = namedLists();
  const empty = Object.keys(L).length === 0;
  return (
    <div className="data">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        {empty && (
          <text x={W / 2} y={H / 2} textAnchor="middle" className="d-msg">
            No lists in this problem
          </text>
        )}
        {!empty && !s.x && (
          <text x={W / 2} y={H / 2} textAnchor="middle" className="d-msg">
            Press enter to add a variable
          </text>
        )}
        <Plot s={s} L={L} />
        <text x={W / 2} y={H - 4} textAnchor="middle" className="d-varlabel">
          {s.x ?? "Click to add variable"}
        </text>
        <text x={10} y={H / 2} textAnchor="middle" className="d-varlabel" transform={`rotate(-90 10 ${H / 2})`}>
          {s.y ?? "Click to add variable"}
        </text>
      </svg>
    </div>
  );
}

export const dataApp: AppModule<DataState> = {
  id: "data",
  name: "Data & Statistics",
  newState: newData,
  View: DataView,
  onKey: (key) => dataKey(key),
  menu: () => dataMenu(),
};
