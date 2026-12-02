import { press } from "../state/actions";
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

function Touchpad() {
  const hit = (id: string) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    press(id);
  };
  return (
    <div className="touchpad-wrap">
      <span className="tp-label top">↗⋯</span>
      <span className="tp-label left">◂▢</span>
      <span className="tp-label right">▢▸</span>
      <span className="tp-label bottom">▢✓</span>
      <div className="touchpad">
        <button className="tp up" onPointerDown={hit("up")}>▴</button>
        <button className="tp down" onPointerDown={hit("down")}>▾</button>
        <button className="tp left" onPointerDown={hit("left")}>◂</button>
        <button className="tp right" onPointerDown={hit("right")}>▸</button>
        <button className="tp click" onPointerDown={hit("click")}>
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
            <path d="M8 6l1 8 2-2 2 4 1.5-.8-2-4h3z" fill="#222" />
            <path d="M5 3l1.5 1.5M11 1v2M16 3l-1.5 1.5" stroke="#c8281e" strokeWidth="1.4" />
          </svg>
        </button>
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
