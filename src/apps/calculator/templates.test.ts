import { describe, expect, it } from "vitest";
import { templateToLatex } from "./templates";
import { latexToLinear } from "../../engine/latex";

describe("templateToLatex", () => {
  it("builds 2D templates", () => {
    expect(templateToLatex("nCr(□,)")).toBe("\\operatorname{nCr}\\left(#?,#?\\right)");
    expect(templateToLatex("sin(□)")).toBe("\\sin\\left(#?\\right)");
    expect(templateToLatex("sum(□,k,1,)")).toBe("\\operatorname{sum}\\left(#?,k,1,#?\\right)");
    expect(templateToLatex("linsolve([□,],[x,y])")).toBe("\\operatorname{linsolve}\\left(\\left[#?,#?\\right],\\left[x,y\\right]\\right)");
    expect(templateToLatex("√(□)")).toBe("\\sqrt{#?}");
  });
  it("round-trips through the converter", () => {
    expect(latexToLinear(templateToLatex("nCr(5,2)"))).toBe("nCr(5,2)");
  });
});
