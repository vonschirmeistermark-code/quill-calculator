import { useEffect, useRef } from "react";
import type { AppModule } from "../types";
import { type CalcState, newCalc } from "../../state/model";
import { Tex } from "../../ui/Tex";
import { updatePageState, useAppState } from "../../state/store";
import { createField, releaseField } from "./field";
import { calcKey, calculatorMenu } from "./logic";

function CalculatorView({ page, active }: { page: { state: CalcState }; active: boolean }) {
  const c = page.state;
  const { busy } = useAppState();
  const scroller = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const mf = createField(el, c.entry, (latex) => updatePageState<CalcState>((st) => ({ ...st, entry: latex })));
    requestAnimationFrame(() => mf.isConnected && mf.focus());
    return () => {
      releaseField(mf);
      mf.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (c.sel === null) el.scrollTop = el.scrollHeight;
    else el.querySelector(".sel")?.scrollIntoView({ block: "nearest" });
  }, [c.history.length, c.sel]);

  // Clicking an entry or answer selects it; clicking it again pastes it into the entry line.
  const pick = (n: number) => (e: React.PointerEvent) => {
    e.preventDefault();
    if (c.sel === n) return calcKey("enter");
    updatePageState<CalcState>((st) => ({ ...st, sel: n }));
  };
  return (
    <div className="calc" ref={scroller}>
      {c.history.map((h, i) => (
        <div className="calc-item" key={h.id}>
          <div className={"calc-in" + (c.sel === 2 * i ? " sel" : "")} onPointerDown={pick(2 * i)}>
            <Tex tex={h.inputLatex} fallback={h.input} />
          </div>
          <div className={"calc-out" + (c.sel === 2 * i + 1 ? " sel" : "")} onPointerDown={pick(2 * i + 1)}>
            {h.outputLatex && <Tex tex={h.outputLatex} fallback={h.text} />}
          </div>
        </div>
      ))}
      <div
        className={"calc-entry" + (c.sel === null && active ? " on" : "")}
        onPointerDown={() => c.sel !== null && updatePageState<CalcState>((st) => ({ ...st, sel: null }))}
      >
        <div className="calc-field" ref={host} />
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
