import type { AppModule } from "../types";
import type { MenuItem } from "../../state/model";
import { currentPage, updatePageState } from "../../state/store";
import { dist, distToLine, type Kind, LINE_KINDS, measure, type Obj, type P, resolve } from "./geo";
import "./geometry.css";

type Tool = Kind;
type Need = "P" | "L" | "T";

const NEEDS: Partial<Record<Tool, Need[]>> = {
  point: ["P"],
  midpoint: ["P", "P"],
  segment: ["P", "P"],
  line: ["P", "P"],
  ray: ["P", "P"],
  vector: ["P", "P"],
  circle: ["P", "P"],
  triangle: ["P", "P", "P"],
  perp: ["P", "L"],
  parallel: ["P", "L"],
  length: ["T"],
  area: ["T"],
  slope: ["L"],
  angle: ["P", "P", "P"],
};

const TOOL_NAMES: Partial<Record<Tool, string>> = {
  point: "Point",
  midpoint: "Midpoint",
  segment: "Segment",
  line: "Line",
  ray: "Ray",
  vector: "Vector",
  circle: "Circle",
  triangle: "Triangle",
  perp: "Perpendicular",
  parallel: "Parallel",
  length: "Length",
  area: "Area",
  slope: "Slope",
  angle: "Angle",
};

export type GeoState = {
  objs: Obj[];
  tool: Tool | null;
  picked: string[];
  cursor: P; // world units
  grab: string | null;
  sel: string | null;
  labels: Record<string, string>;
};

const W = 400;
const H = 276;
const S = 40; // pixels per unit ("1 cm")
const sx = (x: number) => W / 2 + x * S;
const sy = (y: number) => H / 2 - y * S;
const HIT = 10 / S;

const newGeo = (): GeoState => ({ objs: [], tool: null, picked: [], cursor: { x: 0, y: 0 }, grab: null, sel: null, labels: {} });
const set = (fn: (s: GeoState) => GeoState) => updatePageState<GeoState>(fn);
const st = () => currentPage()?.state as GeoState;

let n = 0;
const gid = () => Date.now().toString(36) + (n++).toString(36);

function nextLabel(s: GeoState) {
  const used = new Set(Object.values(s.labels));
  for (let i = 0; i < 26 * 4; i++) {
    const l = String.fromCharCode(65 + (i % 26)) + (i >= 26 ? String(Math.floor(i / 26)) : "");
    if (!used.has(l)) return l;
  }
  return "?";
}

function hitPoint(s: GeoState, r: Map<string, unknown>, at: P): string | null {
  let best: string | null = null;
  let bd = HIT * 1.2;
  for (const o of s.objs) {
    if (o.kind !== "point" && o.kind !== "midpoint") continue;
    const p = r.get(o.id) as P | undefined;
    if (p && dist(p, at) < bd) {
      bd = dist(p, at);
      best = o.id;
    }
  }
  return best;
}

function hitShape(s: GeoState, r: Map<string, unknown>, at: P, linesOnly: boolean): string | null {
  for (const o of [...s.objs].reverse()) {
    const v = r.get(o.id) as any;
    if (!v) continue;
    if (LINE_KINDS.includes(o.kind)) {
      if (distToLine(at, v.a, v.b, o.kind === "segment" || o.kind === "vector") < HIT) return o.id;
    } else if (!linesOnly && o.kind === "circle") {
      if (Math.abs(dist(at, v.c) - v.r) < HIT || dist(at, v.c) < v.r) return o.id;
    } else if (!linesOnly && o.kind === "triangle") {
      const ps = v as P[];
      for (let i = 0; i < 3; i++) if (distToLine(at, ps[i], ps[(i + 1) % 3], true) < HIT) return o.id;
      if (inTriangle(at, ps)) return o.id;
    }
  }
  return null;
}

function inTriangle(p: P, [a, b, c]: P[]) {
  const side = (u: P, v: P) => (v.x - u.x) * (p.y - u.y) - (v.y - u.y) * (p.x - u.x);
  const d1 = side(a, b);
  const d2 = side(b, c);
  const d3 = side(c, a);
  return (d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0);
}

function makeObj(tool: Tool, ids: string[]): Obj | null {
  const id = gid();
  switch (tool) {
    case "midpoint":
      return { id, kind: "midpoint", a: ids[0], b: ids[1] };
    case "segment":
    case "line":
    case "ray":
    case "vector":
      return ids[0] === ids[1] ? null : { id, kind: tool, a: ids[0], b: ids[1] };
    case "circle":
      return ids[0] === ids[1] ? null : { id, kind: "circle", c: ids[0], p: ids[1] };
    case "triangle":
      return { id, kind: "triangle", a: ids[0], b: ids[1], c: ids[2] };
    case "perp":
    case "parallel":
      return { id, kind: tool, p: ids[0], l: ids[1] };
    case "length":
    case "area":
    case "slope":
      return { id, kind: tool, t: ids[0] };
    case "angle":
      return { id, kind: "angle", a: ids[0], b: ids[1], c: ids[2] };
  }
  return null;
}

/** The click: use the current tool, or select / grab with no tool. */
function click(at?: P) {
  set((s0) => {
    let s = at ? { ...s0, cursor: at } : s0;
    const r = resolve(s.objs);
    const c = s.cursor;
    if (!s.tool) {
      if (s.grab) return { ...s, grab: null };
      const p = hitPoint(s, r, c);
      const pObj = p && s.objs.find((o) => o.id === p);
      if (pObj && pObj.kind === "point") return { ...s, grab: p, sel: p };
      return { ...s, sel: p ?? hitShape(s, r, c, false) };
    }
    const t = s.tool;
    const need = NEEDS[t]![s.picked.length];
    let id: string | null = null;
    if (need === "P") {
      id = hitPoint(s, r, c);
      if (!id) {
        id = gid();
        s = {
          ...s,
          objs: [...s.objs, { id, kind: "point", x: c.x, y: c.y }],
          labels: { ...s.labels, [id]: nextLabel(s) },
        };
      }
    } else id = hitShape(s, r, c, need === "L");
    if (!id) return s;
    const picked = [...s.picked, id];
    if (picked.length < NEEDS[t]!.length) return { ...s, picked };
    if (t === "point") return { ...s, picked: [] };
    const obj = makeObj(t, picked);
    if (!obj) return { ...s, picked: [] };
    const labels = obj.kind === "midpoint" ? { ...s.labels, [obj.id]: nextLabel(s) } : s.labels;
    return { ...s, objs: [...s.objs, obj], labels, picked: [] };
  });
}

function deleteSelected() {
  set((s) => {
    if (!s.sel) return s;
    // remove the object and everything built on it
    const gone = new Set([s.sel]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const o of s.objs) {
        if (gone.has(o.id)) continue;
        const refs = Object.entries(o)
          .filter(([k]) => !["id", "kind", "x", "y"].includes(k))
          .map(([, v]) => v as string);
        if (refs.some((x) => gone.has(x))) {
          gone.add(o.id);
          changed = true;
        }
      }
    }
    return { ...s, objs: s.objs.filter((o) => !gone.has(o.id)), sel: null, grab: null };
  });
}

function geoKey(key: string) {
  const s = st();
  if (!s) return;
  const step = 0.25;
  const move = (dx: number, dy: number) =>
    set((x) => {
      const cursor = { x: x.cursor.x + dx, y: x.cursor.y + dy };
      if (!x.grab) return { ...x, cursor };
      return { ...x, cursor, objs: x.objs.map((o) => (o.id === x.grab && o.kind === "point" ? { ...o, x: o.x + dx, y: o.y + dy } : o)) };
    });
  switch (key) {
    case "up":
      return move(0, step);
    case "down":
      return move(0, -step);
    case "left":
      return move(-step, 0);
    case "right":
      return move(step, 0);
    case "click":
    case "enter":
      return click();
    case "esc":
      return set((x) => ({ ...x, tool: null, picked: [], grab: null, sel: null }));
    case "del":
    case "clear":
      return deleteSelected();
  }
}

const tool = (t: Tool): MenuItem => ({ label: TOOL_NAMES[t]!, run: () => set((s) => ({ ...s, tool: t, picked: [], grab: null })) });

function geoMenu(): MenuItem[] {
  return [
    { label: "Actions", icon: "actions", sub: [{ label: "Delete", run: deleteSelected }, { label: "Clear Page", run: () => set(() => newGeo()) }] },
    { label: "View", icon: "view", sub: [{ label: "Reset Pointer", run: () => set((s) => ({ ...s, cursor: { x: 0, y: 0 } })) }] },
    { label: "Points & Lines", icon: "graphentry", sub: [tool("point"), tool("line"), tool("segment"), tool("ray"), tool("vector")] },
    { label: "Measurement", icon: "trace", sub: [tool("length"), tool("area"), tool("slope"), tool("angle")] },
    { label: "Shapes", icon: "layout", sub: [tool("circle"), tool("triangle")] },
    { label: "Construction", icon: "analyse", sub: [tool("perp"), tool("parallel"), tool("midpoint")] },
    { label: "Transformation", icon: "zoom", sub: [{ label: "Coming in a later phase", disabled: true }] },
  ];
}

const PROMPTS: Record<Need, string> = { P: "point", L: "line", T: "object" };

function extend(a: P, b: P, kind: Kind): [P, P] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const k = 40 / (Math.hypot(dx, dy) || 1);
  if (kind === "ray") return [a, { x: a.x + dx * k, y: a.y + dy * k }];
  return [
    { x: a.x - dx * k, y: a.y - dy * k },
    { x: a.x + dx * k, y: a.y + dy * k },
  ];
}

function GeoView({ page }: { page: { state: GeoState } }) {
  const s = page.state;
  const r = resolve(s.objs);
  const cls = (id: string) => "g-obj" + (s.sel === id ? " sel" : "") + (s.picked.includes(id) ? " picked" : "");
  const toWorld = (e: React.PointerEvent<SVGSVGElement>): P => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    const py = ((e.clientY - box.top) / box.height) * H;
    return { x: (px - W / 2) / S, y: (H / 2 - py) / S };
  };
  const need = s.tool ? NEEDS[s.tool]![s.picked.length] : null;
  return (
    <div className="geo">
      <svg
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        onPointerDown={(e) => {
          e.preventDefault();
          click(toWorld(e));
        }}
      >
        <text x={W - 8} y={14} textAnchor="end" className="geo-scale">1 u</text>
        <line x1={W - 8 - S} y1={18} x2={W - 8} y2={18} className="geo-scalebar" />
        {s.objs.map((o) => {
          const v = r.get(o.id) as any;
          if (!v) return null;
          if (o.kind === "segment" || o.kind === "vector")
            return <line key={o.id} className={cls(o.id)} x1={sx(v.a.x)} y1={sy(v.a.y)} x2={sx(v.b.x)} y2={sy(v.b.y)} markerEnd={o.kind === "vector" ? "url(#arrow)" : undefined} />;
          if (o.kind === "line" || o.kind === "ray" || o.kind === "perp" || o.kind === "parallel") {
            const [a, b] = extend(v.a, v.b, o.kind === "ray" ? "ray" : "line");
            return <line key={o.id} className={cls(o.id)} x1={sx(a.x)} y1={sy(a.y)} x2={sx(b.x)} y2={sy(b.y)} />;
          }
          if (o.kind === "circle") return <circle key={o.id} className={cls(o.id) + " shape"} cx={sx(v.c.x)} cy={sy(v.c.y)} r={v.r * S} />;
          if (o.kind === "triangle")
            return <polygon key={o.id} className={cls(o.id) + " shape"} points={(v as P[]).map((p) => `${sx(p.x)},${sy(p.y)}`).join(" ")} />;
          return null;
        })}
        {s.objs.map((o) => {
          const text = measure(o, s.objs, r);
          if (text === null) return null;
          let at: P = { x: 0, y: 0 };
          if (o.kind === "angle") at = r.get(o.b) as P;
          else {
            const v = r.get((o as { t: string }).t) as any;
            if (v?.a) at = { x: (v.a.x + v.b.x) / 2, y: (v.a.y + v.b.y) / 2 };
            else if (v?.c) at = v.c;
            else if (Array.isArray(v)) at = { x: (v[0].x + v[1].x + v[2].x) / 3, y: (v[0].y + v[1].y + v[2].y) / 3 };
          }
          return (
            <text key={o.id} className="geo-measure" x={sx(at.x) + 6} y={sy(at.y) + (o.kind === "angle" ? 16 : -6)}>
              {text}
            </text>
          );
        })}
        {s.objs.map((o) => {
          if (o.kind !== "point" && o.kind !== "midpoint") return null;
          const p = r.get(o.id) as P | undefined;
          if (!p) return null;
          return (
            <g key={o.id}>
              <circle className={"geo-pt " + cls(o.id) + (s.grab === o.id ? " grab" : "")} cx={sx(p.x)} cy={sy(p.y)} r={3.5} />
              <text className="geo-label" x={sx(p.x) + 5} y={sy(p.y) - 5}>
                {s.labels[o.id] ?? ""}
              </text>
            </g>
          );
        })}
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0 0L10 5L0 10z" fill="#1d4fa3" />
          </marker>
        </defs>
        <g className="geo-cursor" transform={`translate(${sx(s.cursor.x)},${sy(s.cursor.y)})`}>
          <path d="M0 0L0 13L3.5 10L6 15L8 14L5.5 9L10 9Z" />
        </g>
      </svg>
      <div className="geo-status">
        {s.tool
          ? `${TOOL_NAMES[s.tool]}: choose a ${PROMPTS[need ?? "P"]} (${s.picked.length + 1} of ${NEEDS[s.tool]!.length}) · esc to stop`
          : s.grab
            ? "Moving point: arrows move it, click to drop"
            : "menu for tools · click a point to move it · del deletes"}
      </div>
    </div>
  );
}

export const geometryApp: AppModule<GeoState> = {
  id: "geometry",
  name: "Geometry",
  newState: newGeo,
  View: GeoView,
  onKey: (key) => geoKey(key),
  menu: () => geoMenu(),
};
