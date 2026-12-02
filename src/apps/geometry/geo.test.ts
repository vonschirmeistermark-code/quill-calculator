import { describe, expect, it } from "vitest";
import { angleAt, measure, type Obj, polygonArea, resolve } from "./geo";

describe("geometry", () => {
  const objs: Obj[] = [
    { id: "A", kind: "point", x: 0, y: 0 },
    { id: "B", kind: "point", x: 4, y: 0 },
    { id: "C", kind: "point", x: 0, y: 3 },
    { id: "T", kind: "triangle", a: "A", b: "B", c: "C" },
    { id: "M", kind: "midpoint", a: "A", b: "B" },
  ];
  it("resolves dependent points", () => {
    expect(resolve(objs).get("M")).toEqual({ x: 2, y: 0 });
  });
  it("measures", () => {
    const r = resolve(objs);
    expect(measure({ id: "m", kind: "area", t: "T" }, objs, r)).toBe("6 u²");
    expect(measure({ id: "m", kind: "length", t: "T" }, objs, r)).toBe("12 u");
    expect(angleAt({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(90);
    expect(polygonArea([{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }])).toBe(2);
  });
});
