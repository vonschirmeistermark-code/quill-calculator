import { describe, expect, it } from "vitest";
import { isRationalText, tidyFloatLatex, toGiac } from "./translate";

describe("toGiac", () => {
  it("maps keypad symbols", () => {
    expect(toGiac("2·π")).toBe("2*pi");
    expect(toGiac("√(8")).toBe("sqrt(8)");
    expect(toGiac("5→a")).toBe("5=>a");
    expect(toGiac("log(100)")).toBe("tlog(100)");
    expect(toGiac("ans+1")).toBe("qans+1");
    expect(toGiac("3ᴇ2")).toBe("3e2");
    expect(toGiac("{1,2}*2")).toBe("[1,2]*2");
  });
  it("handles Define and DelVar", () => {
    expect(toGiac("Define f(x)=x^2+1")).toBe("f(x):=x^2+1");
    expect(toGiac("DelVar a")).toBe("purge(a)");
  });
  it("closes open brackets", () => {
    expect(toGiac("sin(cos(1")).toBe("sin(cos(1))");
  });
});

describe("isRationalText", () => {
  it("spots exact rationals", () => {
    expect(isRationalText("51/10")).toBe(true);
    expect(isRationalText("-3")).toBe(true);
    expect(isRationalText("[1,2/3]")).toBe(true);
    expect(isRationalText("2*sqrt(2)")).toBe(false);
    expect(isRationalText("0.5")).toBe(false);
    expect(isRationalText("x+1")).toBe(false);
  });
});

describe("tidyFloatLatex", () => {
  it("formats decimals like the handheld", () => {
    expect(tidyFloatLatex("2.0")).toBe("2.");
    expect(tidyFloatLatex("1.18059e+21")).toBe("1.18059\\mathrm{E}21");
    expect(tidyFloatLatex("1.2345e-05")).toBe("1.2345\\mathrm{E}-5");
  });
});

describe("finance arguments", () => {
  it("fills left-out optional arguments", () => {
    expect(toGiac("amortTbl(12,60,10,5000,,,12,12)")).toBe("amortTbl(12,60,10,5000,undef,undef,12,12)");
    expect(toGiac("tvmFV(10,5,0,-100,)")).toBe("tvmFV(10,5,0,-100)");
    expect(toGiac("ΣInt(1,12,60,10,5000)")).toBe("sumInt(1,12,60,10,5000)");
  });
});
