import { useRef } from "react";
import { press } from "../state/actions";
import { movePointer } from "../state/extras";
import { useAppState } from "../state/store";
import { CatalogGlyph, HomeIcon, PadGlyph, TemplatesGlyph } from "./Icons";
import { ALPHA_ROWS, type KeySpec, MATH_ROWS, MOD_ROW, NAV_LEFT, NAV_RIGHT } from "./keypadLayout";

function Label({ label }: { label: string }) {
  if (label === "glyph:pad") return <PadGlyph />;
  if (label === "glyph:home") return <span className="homekey"><HomeIcon />on</span>;
  if (label === "glyph:templates") return <TemplatesGlyph />;
  if (label === "glyph:catalog") return <CatalogGlyph />;
  return <>{label}</>;
}

function Key({ k, className = "" }: { k: KeySpec; className?: string }) {
  const { mods } = useAppState();
  const latched = (k.id === "ctrl" && mods.ctrl) || (k.id === "shift" && (mods.shift || mods.caps));
  return (
    <div className={"keywrap " + className}>
      <span className="alt">{k.alt ?? ""}</span>
      <button
        className={"key" + (k.dark ? " dark" : "") + (k.red ? " red" : "") + (k.wide ? " wide" : "") + (latched ? " latched" : "")}
        onPointerDown={(e) => {
          e.preventDefault();
          press(k.id);
        }}
        title={k.id}
      >
        <Label label={k.label} />
      </button>
    </div>
  );
}

function RockerKeys({ pair }: { pair: [KeySpec, KeySpec] }) {
  return (
    <div className="rocker">
      <div className="alts">
        <span className="alt">{pair[0].alt ?? ""}</span>
        <span className="alt">{pair[1].alt ?? ""}</span>
      </div>
      <div className="pill">
        {pair.map((k) => (
          <button
            key={k.id}
            className="half"
            onPointerDown={(e) => {
              e.preventDefault();
              press(k.id);
            }}
            title={k.id}
          >
            <Label label={k.label} />
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * The touchpad: tap an edge for an arrow (hold to repeat), tap the middle to click,
 * or drag/swipe (mouse drag or two-finger trackpad swipe) to move the on-screen pointer.
 */
function Touchpad() {
  const drag = useRef<{ x: number; y: number; moved: boolean; key: string; repeat?: ReturnType<typeof setTimeout> } | null>(null);
  const wheelRest = useRef(0);
  const stopRepeat = () => {
    if (drag.current?.repeat) clearTimeout(drag.current.repeat);
  };
  const onDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const key = (e.target as HTMLElement).closest<HTMLElement>("[data-k]")?.dataset.k ?? "";
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, moved: false, key };
    if (key && key !== "click") {
      const rep = (delay: number) => {
        drag.current!.repeat = setTimeout(() => {
          if (!drag.current || drag.current.moved) return;
          drag.current.key = ""; // already pressed by the repeat
          press(key);
          rep(90);
        }, delay);
      };
      rep(400); // holding an edge repeats the arrow; a tap presses it once on release
    }
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    d.moved = true;
    stopRepeat();
    // The device is scaled; move the pointer by screen pixels, a bit faster than the finger.
    const scale = (e.currentTarget as HTMLElement).getBoundingClientRect().width / 168;
    movePointer((dx / scale) * 1.8, (dy / scale) * 1.8);
    d.x = e.clientX;
    d.y = e.clientY;
  };
  const onUp = () => {
    const d = drag.current;
    stopRepeat();
    drag.current = null;
    if (d && !d.moved && d.key) press(d.key);
  };
  const onWheel = (e: React.WheelEvent) => {
    // two-finger swipe on a Mac trackpad
    wheelRest.current = 0;
    movePointer(-e.deltaX * 0.6, -e.deltaY * 0.6);
  };
  return (
    <div className="touchpad-wrap">
      <span className="tp-label top">↗⋯</span>
      <span className="tp-label left">◂▢</span>
      <span className="tp-label right">▢▸</span>
      <span className="tp-label bottom">▢✓</span>
      <div
        className="touchpad"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onWheel={onWheel}
        title="Click the edges for arrows, the middle to click. Drag or two-finger swipe to move the pointer."
      >
        <span className="tp up" data-k="up">▴</span>
        <span className="tp down" data-k="down">▾</span>
        <span className="tp left" data-k="left">◂</span>
        <span className="tp right" data-k="right">▸</span>
        <span className="tp click" data-k="click">
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
            <path d="M8 6l1 8 2-2 2 4 1.5-.8-2-4h3z" fill="#222" />
            <path d="M5 3l1.5 1.5M11 1v2M16 3l-1.5 1.5" stroke="#c8281e" strokeWidth="1.4" />
          </svg>
        </span>
      </div>
    </div>
  );
}

export function Keypad() {
  return (
    <div className="keypad">
      <div className="nav">
        <div className="navcol">{NAV_LEFT.map((k) => <Key key={k.id} k={k} />)}</div>
        <Touchpad />
        <div className="navcol">{NAV_RIGHT.map((k) => <Key key={k.id} k={k} />)}</div>
      </div>
      <div className="lower">
        <div className="modrow">
          {MOD_ROW.map((k, i) => (k ? <Key key={k.id} k={k} /> : <div key={i} className="spacer" />))}
        </div>
        {MATH_ROWS.map((r, i) => (
          <div className="mathrow" key={i}>
            <RockerKeys pair={r.left} />
            <div className="mid">{r.mid.map((k) => <Key key={k.id} k={k} />)}</div>
            {Array.isArray(r.right) ? <RockerKeys pair={r.right} /> : <Key k={r.right} className="enterwrap" />}
          </div>
        ))}
        <div className="alpha">
          {ALPHA_ROWS.map((row, i) => (
            <div className={"alpharow r" + i} key={i}>
              {row.map((k) => <Key key={k.id} k={k} className="small" />)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
