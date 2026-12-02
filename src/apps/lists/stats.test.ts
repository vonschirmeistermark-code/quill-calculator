import { describe, expect, it } from "vitest";
import { linReg, oneVar } from "./stats";

describe("stats", () => {
  it("one-variable statistics with the handheld's quartiles", () => {
    const s = oneVar([1, 2, 3, 4, 5, 6, 7]);
    expect(s["x̄"]).toBe(4);
    expect(s.Q1X).toBe(2);
    expect(s.Q3X).toBe(6);
    expect(s.MedianX).toBe(4);
    expect(s["sx := sn-1x"]).toBeCloseTo(2.160247, 5);
  });
  it("linear regression", () => {
    const r = linReg([1, 2, 3], [2, 4, 6.2]);
    expect(r.m).toBeCloseTo(2.1, 6);
    expect(r.r).toBeGreaterThan(0.99);
  });
});
