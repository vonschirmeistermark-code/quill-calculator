import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "katex/dist/katex.min.css";
import "./ui/device.css";
import { Keypad } from "./ui/Keypad";
import { Screen } from "./ui/Screen";
import { installKeyboard } from "./ui/keyboard";
import { getState, setState, useAppState } from "./state/store";
import { newPage } from "./apps/registry";
import { bootCalc } from "./engine/calc";
import { migrateOldDocs } from "./state/documents";

if (getState().scratch.pages.length === 0)
  setState((s) => ({ ...s, scratch: { pages: [newPage("calculator"), newPage("graphs")], current: 0 } }));

installKeyboard();
void migrateOldDocs();
bootCalc().catch((e) => console.error("Engine failed to start", e));

const DEVICE_W = 470;

function Device() {
  const { keypadVisible } = useAppState();
  const [scale, setScale] = useState(1);
  const deviceH = keypadVisible ? 1000 : 380;
  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / (DEVICE_W + 24), window.innerHeight / (deviceH + 24), 2.2));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [deviceH]);
  return (
    <div className="stage">
      <div className={"device" + (keypadVisible ? "" : " no-keypad")} style={{ transform: `scale(${scale})` }}>
        <div className="face-top">
          <div className="brand">Quill</div>
          <div className="bezel">
            <Screen />
          </div>
          {keypadVisible && <Keypad />}
        </div>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Device />
  </StrictMode>,
);
