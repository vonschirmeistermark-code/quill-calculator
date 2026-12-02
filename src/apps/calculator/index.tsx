import { useEffect, useRef } from "react";
import type { AppModule } from "../types";
import { type CalcState, newCalc } from "../../state/model";
import { Tex } from "../../ui/Tex";
import { useAppState } from "../../state/store";
import { calcKey, calculatorMenu } from "./logic";

function CalculatorView({ page, active }: { page: { state: CalcState }; active: boolean }) {
  const c = page.state;
  const { busy } = useAppState();
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (c.sel === null) el.scrollTop = el.scrollHeight;
    else el.querySelector(".sel")?.scrollIntoView({ block: "nearest" });
  }, [c.history.length, c.sel]);

  return (
    <div className="calc" ref={scroller}>
      {c.history.map((h, i) => (
        <div className="calc-item" key={h.id}>
          <div className={"calc-in" + (c.sel === 2 * i ? " sel" : "")}>
            <Tex tex={h.inputLatex} fallback={h.input} />
          </div>
          <div className={"calc-out" + (c.sel === 2 * i + 1 ? " sel" : "")}>
            {h.outputLatex && <Tex tex={h.outputLatex} fallback={h.text} />}
          </div>
        </div>
      ))}
      <div className="calc-entry">
        <span>{c.entry.slice(0, c.cursor)}</span>
        {active && c.sel === null && <span className={"caret" + (busy ? " busy" : "")} />}
        <span>{c.entry.slice(c.cursor)}</span>
        {busy && <span className="spinner">⧗</span>}
      </div>
    </div>
  );
}

export const calculatorApp: AppModule<CalcState> = {
  id: "calculator",
  name: "Calculator",
  newState: newCalc,
  View: CalculatorView,
  onKey: (key) => calcKey(key),
  menu: () => calculatorMenu(),
};
