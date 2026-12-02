// Geometry objects and how dependent objects are worked out.

export type P = { x: number; y: number };

export type Obj =
  | { id: string; kind: "point"; x: number; y: number }
  | { id: string; kind: "midpoint"; a: string; b: string }
  | { id: string; kind: "segment" | "line" | "ray" | "vector"; a: string; b: string }
  | { id: string; kind: "circle"; c: string; p: string }
  | { id: string; kind: "triangle"; a: string; b: string; c: string }
  | { id: string; kind: "perp" | "parallel"; p: string; l: string }
  | { id: string; kind: "length" | "area" | "slope"; t: string }
  | { id: string; kind: "angle"; a: string; b: string; c: string };

export type Kind = Obj["kind"];

export const POINT_KINDS: Kind[] = ["point", "midpoint"];
export const LINE_KINDS: Kind[] = ["segment", "line", "ray", "vector", "perp", "parallel"];

export function resolve(objs: Obj[]): Map<string, unknown> {
  const out = new Map<string, unknown>();
  const pt = (id: string) => out.get(id) as P | undefined;
  const ln = (id: string) => out.get(id) as { a: P; b: P } | undefined;
  for (const o of objs) {
    switch (o.kind) {
      case "point":
        out.set(o.id, { x: o.x, y: o.y });
        break;
      case "midpoint": {
        const a = pt(o.a);
        const b = pt(o.b);
        if (a && b) out.set(o.id, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        break;
      }
      case "segment":
      case "line":
      case "ray":
      case "vector": {
        const a = pt(o.a);
        const b = pt(o.b);
        if (a && b) out.set(o.id, { a, b });
        break;
      }
      case "circle": {
        const c = pt(o.c);
        const p = pt(o.p);
        if (c && p) out.set(o.id, { c, r: Math.hypot(p.x - c.x, p.y - c.y) });
        break;
      }
      case "triangle": {
        const ps = [o.a, o.b, o.c].map(pt);
        if (ps.every(Boolean)) out.set(o.id, ps);
        break;
      }
      case "perp":
      case "parallel": {
        const p = pt(o.p);
        const l = ln(o.l);
        if (!p || !l) break;
        let dx = l.b.x - l.a.x;
        let dy = l.b.y - l.a.y;
        if (o.kind === "perp") [dx, dy] = [-dy, dx];
        out.set(o.id, { a: p, b: { x: p.x + dx, y: p.y + dy } });
        break;
      }
      default:
        break;
    }
  }
  return out;
}

export const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);

export function polygonArea(ps: P[]) {
  let s = 0;
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i];
    const b = ps[(i + 1) % ps.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

/** Angle ABC in degrees. */
export function angleAt(a: P, b: P, c: P) {
  const v1 = Math.atan2(a.y - b.y, a.x - b.x);
  const v2 = Math.atan2(c.y - b.y, c.x - b.x);
  let d = Math.abs(v1 - v2) * (180 / Math.PI);
  if (d > 180) d = 360 - d;
  return d;
}

/** Distance from point p to the line (or segment) through a and b. */
export function distToLine(p: P, a: P, b: P, segment: boolean) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  if (segment) t = Math.max(0, Math.min(1, t));
  return dist(p, { x: a.x + t * dx, y: a.y + t * dy });
}

/** The value a measurement shows, or null if its objects are gone. */
export function measure(o: Obj, objs: Obj[], r: Map<string, unknown>): string | null {
  const f = (v: number) => Number(v.toPrecision(3)).toString();
  if (o.kind === "angle") {
    const [a, b, c] = [o.a, o.b, o.c].map((id) => r.get(id) as P | undefined);
    return a && b && c ? `${f(angleAt(a, b, c))}°` : null;
  }
  if (o.kind !== "length" && o.kind !== "area" && o.kind !== "slope") return null;
  const t = objs.find((x) => x.id === o.t);
  const v = r.get(o.t);
  if (!t || !v) return null;
  if (o.kind === "length") {
    if (t.kind === "circle") return `${f(2 * Math.PI * (v as { r: number }).r)} u`;
    if (t.kind === "triangle") {
      const ps = v as P[];
      return `${f(dist(ps[0], ps[1]) + dist(ps[1], ps[2]) + dist(ps[2], ps[0]))} u`;
    }
    if ("a" in (v as object)) {
      const l = v as { a: P; b: P };
      return `${f(dist(l.a, l.b))} u`;
    }
  }
  if (o.kind === "area") {
    if (t.kind === "circle") return `${f(Math.PI * (v as { r: number }).r ** 2)} u²`;
    if (t.kind === "triangle") return `${f(polygonArea(v as P[]))} u²`;
  }
  if (o.kind === "slope" && "a" in (v as object)) {
    const l = v as { a: P; b: P };
    const dx = l.b.x - l.a.x;
    return dx === 0 ? "undef" : f((l.b.y - l.a.y) / dx);
  }
  return null;
}
