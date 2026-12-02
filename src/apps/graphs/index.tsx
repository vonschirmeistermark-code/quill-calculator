import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { AppModule } from "../types";
import type { Page } from "../../state/model";
import { useAppState } from "../../state/store";
import { fmt } from "./format";
import { type GraphsState, fieldLabels, fnId, newGraphs, splitRel } from "./model";
import { draw, type Frame, toX, toY, X, Y } from "./render";
import {
  clickAt,
  compiled,
  digitsLabel,
  editFn,
  graphsKey,
  graphsMenu,
  panBy,
  plotSize,
  pointerAt,
  SETTINGS_FIELDS,
  TABLE_FIELDS,
  WINDOW_FIELDS,
  wheelZoom,
  withDefaults,
} from "./logic";
import "./graphs.css";

function EntryLine({ s, active }: { s: GraphsState; active: boolean }) {
  const e = s.entry;
  const labels = fieldLabels(e.kind, e.n);
  const rows = labels.map((lab, i) => {
    let text = e.text[i] ?? "";
    let prefix = lab;
    if (e.kind === "f" && i === 0) {
      const [rel] = splitRel(text);
      if (rel !== "=") prefix = "y"; // f1(x)= turns into y> for an inequality
    }
    const focus = active && i === e.field;
    return (
      <div key={i} className={"g-entry-row" + (i === e.field ? " cur" : "")}>
        <span className="g-entry-prefix">{prefix}</span>
        <span className="g-entry-field">
          {focus ? (
            <>
              {text.slice(0, e.cursor)}
              <span className="caret" />
              {text.slice(e.cursor)}
            </>
          ) : (
            (text ||= " ")
          )}
        </span>
      </div>
    );
  });
  const count = s.fns.length;
  return (
    <div className="g-entry">
      <span className="g-entry-expand" title="▲▼ move between functions">
        {e.at > 0 ? "▴" : " "}
        <br />
        {e.at < count ? "▾" : " "}
      </span>
      <div className="g-entry-rows">{rows}</div>
    </div>
  );
}

function Table({ s }: { s: GraphsState }) {
  const t = s.table!;
  const c = compiled(s);
  const fs = [...c.f.values()].filter((e) => !e.fn.hidden && e.fn.rel === "=");
  const rows = Array.from({ length: 12 }, (_, i) => t.start + (t.row + i) * t.step);
  const d = { mode: "float" as const, n: 6 };
  return (
    <div className={"g-table" + (s.focus === "table" ? " focus" : "")}>
      <table>
        <thead>
          <tr>
            <th>x</th>
            {fs.map((e) => (
              <th key={fnId(e.fn)} style={{ color: e.fn.color }}>
                f{e.fn.n}(x)
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((x, i) => (
            <tr key={i} className={i === 0 && s.focus === "table" ? "sel" : ""}>
              <td>{fmt(Math.round(x * 1e10) / 1e10, d)}</td>
              {fs.map((e) => (
                <td key={fnId(e.fn)}>{fmt(e.eval(x), d)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Dialog({ s }: { s: GraphsState }) {
  const d = s.dialog!;
  const buttons = (
    <div className="dlg-buttons">
      <span className="dlg-btn sel">OK</span>
      <span className="dlg-btn">Cancel</span>
    </div>
  );
  if (d.kind === "settings") {
    const dr = d.draft;
    const vals = [
      digitsLabel(dr.digits),
      { none: "No Grid", dot: "Dot Grid", line: "Lined Grid" }[dr.grid],
      dr.axes ? "Show" : "Hide",
      dr.endValues ? "On" : "Off",
      dr.autoPOI ? "On" : "Off",
      dr.labels ? "On" : "Off",
    ];
    return (
      <div className="dlg-shade">
        <div className="dlg">
          <div className="dlg-title">Graphs Settings</div>
          <div className="dlg-body settings">
            {SETTINGS_FIELDS.map((k, i) => (
              <div key={k} className="set-row">
                <span>{k}</span>
                <span className={"set-val" + (i === d.field ? " sel" : "")}>◂ {vals[i]} ▸</span>
              </div>
            ))}
            <small>◂ ▸ change · ▴ ▾ move · enter OK · esc Cancel</small>
          </div>
          {buttons}
        </div>
      </div>
    );
  }
  const labels = d.kind === "window" ? WINDOW_FIELDS : TABLE_FIELDS;
  return (
    <div className="dlg-shade">
      <div className="dlg">
        <div className="dlg-title">{d.kind === "window" ? "Window Settings" : "Table Settings"}</div>
        <div className={"dlg-body g-fields" + (d.kind === "window" ? " two" : "")}>
          {labels.map((k, i) => (
            <div key={k} className="set-row">
              <span>{k}</span>
              <span className={"dlg-field" + (i === d.field ? " sel" : "")}>
                {d.values[i]}
                {i === d.field && <span className="caret" />}
              </span>
            </div>
          ))}
          {d.error && <div className="g-err">{d.error}</div>}
        </div>
        {buttons}
      </div>
    </div>
  );
}

function GraphsView({ page, active }: { page: Page<GraphsState>; active: boolean }) {
  const s = withDefaults(page.state);
  useAppState(); // redraw when the angle setting changes
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ W: 400, H: 276 });

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ W: el.clientWidth, H: el.clientHeight }));
    ro.observe(el);
    setSize({ W: el.clientWidth, H: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const plotW = s.table ? Math.round(size.W * 0.55) : size.W;
  const fr: Frame = { W: plotW, H: size.H, win: s.win };
  plotSize.W = plotW;
  plotSize.H = size.H;

  const c = compiled(s);
  let highlight: string | null = null;
  if (s.tool?.kind === "analyse") highlight = s.tool.step === "graph2" ? s.tool.g : s.tool.step === "graph" ? s.tool.f : null;
  if (s.tool?.kind === "trace") highlight = s.tool.f;
  const editing = s.entry.open && s.fns[s.entry.at] ? fnId(s.fns[s.entry.at]) : null;

  useEffect(() => {
    const cv = canvas.current;
    if (!cv || !fr.W || !fr.H) return;
    const dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(fr.W * dpr) || cv.height !== Math.round(fr.H * dpr)) {
      cv.width = Math.round(fr.W * dpr);
      cv.height = Math.round(fr.H * dpr);
    }
    const ctx = cv.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(ctx, fr, s, c, { highlight, editing });
  });

  // mouse: drag pans, wheel/pinch zooms, clicks feed the active tool
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const units = (e: React.PointerEvent | React.WheelEvent | React.MouseEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * fr.W, py = ((e.clientY - r.top) / r.height) * fr.H;
    return { px, py, x: toX(fr, px), y: toY(fr, py) };
  };
  const onDown = (e: React.PointerEvent) => {
    const u = units(e);
    if (clickAt(u.x, u.y)) return;
    drag.current = { x: e.clientX, y: e.clientY, moved: false };
    (e.target as Element).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const u = units(e);
    if (drag.current) {
      const r = canvas.current!.getBoundingClientRect();
      const dx = ((e.clientX - drag.current.x) / r.width) * (s.win.xmax - s.win.xmin);
      const dy = ((e.clientY - drag.current.y) / r.height) * (s.win.ymax - s.win.ymin);
      if (Math.abs(e.clientX - drag.current.x) + Math.abs(e.clientY - drag.current.y) > 1) {
        drag.current = { x: e.clientX, y: e.clientY, moved: true };
        panBy(-dx, dy);
      }
      return;
    }
    pointerAt(u.x, u.y);
  };
  const onUp = () => {
    drag.current = null;
  };
  const onWheel = (e: React.WheelEvent) => {
    const u = units(e);
    const f = Math.exp(Math.max(-0.5, Math.min(0.5, e.deltaY * (e.ctrlKey ? 0.01 : 0.002))));
    wheelZoom(u.x, u.y, f);
  };
  const onDouble = (e: React.MouseEvent) => {
    // double-click a curve to edit its function
    const u = units(e);
    let best: string | null = null, bd = 8;
    for (const [id, f] of c.f) {
      const d = Math.abs(Y(fr, f.eval(u.x)) - u.py);
      if (d < bd) { bd = d; best = id; }
    }
    for (const p of c.par) {
      for (let i = 0; i <= 200; i++) {
        const t = p.tmin + ((p.tmax - p.tmin) * i) / 200;
        const d = Math.hypot(X(fr, p.x(t)) - u.px, Y(fr, p.y(t)) - u.py);
        if (d < bd) { bd = d; best = fnId(p.fn); }
      }
    }
    if (best) editFn(best);
  };

  const cursor = s.tool ? "crosshair" : "grab";
  return (
    <div className="graphs" ref={wrap}>
      <canvas
        ref={canvas}
        className="g-canvas"
        style={{ width: fr.W, height: fr.H, cursor }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onWheel={onWheel}
        onDoubleClick={onDouble}
      />
      {s.table && <Table s={s} />}
      {s.entry.open && <EntryLine s={s} active={active && !s.dialog} />}
      {s.dialog && <Dialog s={s} />}
    </div>
  );
}

export const graphsApp: AppModule<GraphsState> = {
  id: "graphs",
  name: "Graphs",
  newState: newGraphs,
  View: GraphsView,
  onKey: (key) => graphsKey(key),
  menu: () => graphsMenu(),
};
