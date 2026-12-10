import { StrictMode, useLayoutEffect, useRef, useState } from "react";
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
// Pages saved while an app was still a placeholder have empty state: start them fresh.
setState((s) => ({
  ...s,
  scratch: {
    ...s.scratch,
    pages: s.scratch.pages.map((p) =>
      p.state && typeof p.state === "object" && Object.keys(p.state).length === 0 ? newPage(p.app) : p,
    ),
  },
}));

// ?embed: shown inside another page (e.g. a side panel on the revision site). No side
// margins; the two side buttons sit in a small row above the device instead.
const EMBED = new URLSearchParams(location.search).has("embed");
if (EMBED) document.documentElement.classList.add("embed");

installKeyboard();
void migrateOldDocs();
bootCalc().catch((e) => console.error("Engine failed to start", e));

function Device() {
  const { keypadVisible, big } = useAppState();
  const [scale, setScale] = useState(1);
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const el = ref.current;
      if (!el) return;
      // offsetWidth/Height are the unscaled size, so this fits any layout
      const w = el.offsetWidth + 24;
      const h = el.offsetHeight + 24;
      const [padW, padH] = EMBED ? [8, 34] : [112, 0];
      setScale(Math.min((window.innerWidth - padW) / w, (window.innerHeight - padH) / h, 2.2));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [keypadVisible, big]);
  return (
    <div className="stage">
      <div
        ref={ref}
        className={"device" + (keypadVisible ? "" : " no-keypad") + (big ? " big" : "")}
        style={{ transform: `scale(${scale})` }}
      >
        <div className="face-top">
          <div className="screen-col">
            <div className="brand">Quill</div>
            <div className="bezel">
              <Screen />
            </div>
          </div>
          {keypadVisible && <Keypad />}
        </div>
      </div>
      <div className="side-rail">
        <button
          className={"side-btn" + (big ? " on" : "")}
          onClick={() => setState((s) => ({ ...s, big: !s.big }))}
          title="Bigger screen (⌘B)"
        >
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
            {big ? (
              <path d="M7 2v5H2M11 2v5h5M7 16v-5H2M11 16v-5h5" fill="none" stroke="currentColor" strokeWidth="1.8" />
            ) : (
              <path d="M2 7V2h5M16 7V2h-5M2 11v5h5M16 11v5h-5" fill="none" stroke="currentColor" strokeWidth="1.8" />
            )}
          </svg>
          <span>{big ? "Normal" : "Big screen"}</span>
        </button>
        <button
          className={"side-btn" + (keypadVisible ? "" : " on")}
          onClick={() => setState((s) => ({ ...s, keypadVisible: !s.keypadVisible }))}
          title="Show or hide the keypad"
        >
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
            <rect x="2" y="3" width="14" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="M5 7h2M8 7h2M11 7h2M5 10h2M8 10h2M11 10h2" stroke="currentColor" strokeWidth="1.6" />
          </svg>
          <span>{keypadVisible ? "Hide keys" : "Show keys"}</span>
        </button>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Device />
  </StrictMode>,
);
