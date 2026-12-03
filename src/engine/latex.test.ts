import { describe, expect, it } from "vitest";
import { latexToLinear } from "./latex";
import { toGiac } from "./translate";

const g = (l: string) => toGiac(latexToLinear(l));

describe("latexToLinear", () => {
  it("handles the 2D templates", () => {
    expect(g("\\frac{6}{9}")).toBe("(6)/(9)");
    expect(g("x^{2}+\\sqrt{8}")).toBe("x^2+sqrt(8)");
    expect(g("\\sqrt[3]{8}")).toBe("surd(8,3)");
    expect(g("\\left|-8\\right|")).toBe("abs(-8)");
    expect(g("2\\cdot\\pi")).toBe("2*pi");
    expect(g("\\sin\\left(30\\right)")).toBe("sin(30)");
    expect(g("e^{x+1}")).toBe("e^(x+1)");
    expect(g("nCr\\left(5,2\\right)")).toBe("nCr(5,2)");
    expect(g("\\operatorname{nCr}\\left(5,2\\right)")).toBe("nCr(5,2)");
    expect(g("\\log\\left(100\\right)")).toBe("tlog(100)");
    expect(g("\\left\\lbrace1,2\\right\\rbrace\\cdot2")).toBe("[1,2]*2");
    expect(g("\\begin{bmatrix}1 & 2\\\\ 3 & 4\\end{bmatrix}")).toBe("[[1,2],[3,4]]");
    expect(g("5\\to a")).toBe("5=>a");
    expect(g("3\\mathrm{E}2")).toBe("3e2");
  });
});
