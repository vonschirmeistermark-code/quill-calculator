import { APP_MODULES } from "../apps/registry";
import { APPS } from "../state/model";
import {
  DIGIT_CHOICES,
  HOME_ICONS,
  clickDialogButton,
  clickDialogField,
  clickMenuRow,
  clickScratchTab,
  goHome,
  menuKey,
  press,
} from "../state/actions";
import { setState } from "../state/store";
import { currentPage, useAppState } from "../state/store";
import { Browse, DocTitleBar, PageSorter, StatusRight, docTitle } from "./Documents";
import { AppIcon, Battery, HomeIcon, MenuGlyph } from "./Icons";

function Home() {
  const s = useAppState();
  const sel = s.homeSel;
  const docName = s.doc ? docTitle(s.doc) : null;
  const focusedApp = sel.startsWith("app:") ? APPS.find((a) => "app:" + a.id === sel) : null;
  const item = (id: string, label: string, disabled = false) => (
    <div
      className={"home-item" + (sel === id ? " sel" : "") + (disabled ? " disabled" : "")}
      onPointerDown={() => press("ins:" + id.toLowerCase())}
    >
      <span className="k">{id}</span> {label}
    </div>
  );
  return (
    <div className="home">
      <div className="home-bar">
        <HomeIcon />
        <span className="title">{docName ?? "Home"}</span>
        <Battery />
      </div>
      <div className="home-cols">
        <div>
          <div className="home-h">Scratchpad</div>
          {item("A", "Calculate")}
          {item("B", "Graph")}
        </div>
        <div>
          <div className="home-h">Documents</div>
          {item("1", "New")}
          {item("2", "Browse")}
          {item("3", "Recent…")}
          {item("4", "Current", !s.doc)}
          {item("5", "Settings…")}
        </div>
      </div>
      <div className="home-icons">
        {HOME_ICONS.map((id) => (
          <div
            key={id}
            className={"home-icon" + (sel === id ? " sel" : "")}
            onPointerDown={() => {
              setState((st) => ({ ...st, homeSel: id }));
              press("enter");
            }}
          >
            <AppIcon app={id.slice(4)} size={34} />
          </div>
        ))}
      </div>
      <div className="home-hint">
        {focusedApp ? (
          <>
            Add <b>{focusedApp.name}</b> to: {docName ?? "New Document"}
          </>
        ) : (
          " "
        )}
      </div>
    </div>
  );
}

function TitleBar() {
  const s = useAppState();
  if (s.view !== "scratch") return <DocTitleBar />;
  return (
    <div className="pad-bar">
      {s.scratch.pages.map((p, i) => (
        <span key={p.id} className={"pad-tab" + (i === s.scratch.current ? " cur" : "")} onPointerDown={() => clickScratchTab(i)}>
          <AppIcon app={p.app} size={15} />
        </span>
      ))}
      <span className="pad-title">Scratchpad</span>
      <StatusRight />
      <span className="close" onPointerDown={() => goHome()}>✕</span>
    </div>
  );
}

function PageArea() {
  const s = useAppState();
  const page = currentPage(s);
  if (!page) return <div className="page empty-page" />;
  const App = APP_MODULES[page.app];
  return (
    <div className="page">
      <App.View page={page} active={!s.menu && !s.dialog} />
    </div>
  );
}

function Menus() {
  const s = useAppState();
  if (!s.menu) return null;
  return (
    <>
      <div className="menu-shade" onPointerDown={() => press("esc")} />
      {s.menu.map((level, depth) => (
        <div
          key={depth}
          className="menu"
          style={{ left: 4 + depth * 46, top: 4 + depth * 14, zIndex: 10 + depth }}
        >
          {(() => {
            const VISIBLE = 13;
            const start = Math.max(0, Math.min(level.sel - VISIBLE + 2, level.items.length - VISIBLE));
            return level.items.slice(start, start + VISIBLE).map((it, j) => [it, start + j] as const);
          })().map(([it, i]) => (
            <div
              key={i}
              className={"menu-row" + (i === level.sel ? " sel" : "") + (it.disabled ? " disabled" : "")}
              onPointerDown={(e) => {
                e.stopPropagation();
                clickMenuRow(depth, i);
              }}
            >
              <span className="menu-icon">{depth === 0 || it.icon ? <MenuGlyph name={it.icon} /> : null}</span>
              <span className="menu-k">{menuKey(i)}</span>
              <span className="menu-label">{it.label}</span>
              <span className="menu-sub">{it.sub ? "▸" : ""}</span>
            </div>
          ))}
          {level.items.length > 13 && level.sel < level.items.length - 2 && <div className="menu-more">▼</div>}
        </div>
      ))}
    </>
  );
}

function DialogBox() {
  const { dialog: d } = useAppState();
  if (!d) return null;
  const buttons = (labels: string[], sel: number) => (
    <div className="dlg-buttons">
      {labels.map((l, i) => (
        <span key={l} className={"dlg-btn" + (i === sel ? " sel" : "")} onPointerDown={() => clickDialogButton(i)}>
          {l}
        </span>
      ))}
    </div>
  );
  let body;
  if (d.kind === "error") {
    body = (
      <>
        <div className="dlg-title">{d.title}</div>
        <div className="dlg-body">{d.message}</div>
        {buttons(["OK"], 0)}
      </>
    );
  } else if (d.kind === "confirm") {
    body = (
      <>
        <div className="dlg-title">{d.title}</div>
        <div className="dlg-body">{d.message}</div>
        {buttons(["Yes", "No"], d.sel)}
      </>
    );
  } else if (d.kind === "prompt") {
    body = (
      <>
        <div className="dlg-title">{d.title}</div>
        <div className="dlg-body">
          {d.label} <span className="dlg-field">{d.value}<span className="caret" /></span>
        </div>
        {buttons(["OK", "Cancel"], 0)}
      </>
    );
  } else if (d.kind === "form") {
    body = (
      <>
        <div className="dlg-title">{d.title}</div>
        <div className="dlg-body settings">
          {d.fields.map((f, i) => (
            <div key={f.label} className="set-row" onPointerDown={() => clickDialogField(i)}>
              <span>{f.label}</span>
              <span className={"dlg-field" + (i === d.field ? " sel" : "")}>
                {f.value}
                {i === d.field && <span className="caret" />}
              </span>
            </div>
          ))}
        </div>
        {buttons(["OK", "Cancel"], 0)}
      </>
    );
  } else {
    const dr = d.draft;
    const rows: [string, string][] = [
      ["Display Digits:", `Float ${dr.digits}`],
      ["Angle:", dr.angle === "rad" ? "Radian" : "Degree"],
      ["Calculation Mode:", { auto: "Auto", exact: "Exact", approx: "Approximate" }[dr.mode]],
      ["Exact Maths (CAS):", dr.cas ? "On" : "Off"],
      ["On-screen Keypad:", dr.keypad ? "Show" : "Hide"],
    ];
    body = (
      <>
        <div className="dlg-title">Settings</div>
        <div className="dlg-body settings">
          {rows.map(([k, v], i) => (
            <div key={k} className="set-row" onPointerDown={() => clickDialogField(i)}>
              <span>{k}</span>
              <span className={"set-val" + (i === d.field ? " sel" : "")}>◂ {v} ▸</span>
            </div>
          ))}
          <small>◂ ▸ change · ▴ ▾ move · enter OK · esc Cancel · Float choices {DIGIT_CHOICES.join("/")}</small>
        </div>
        {buttons(["OK", "Cancel"], 0)}
      </>
    );
  }
  return (
    <div className="dlg-shade">
      <div className="dlg">{body}</div>
    </div>
  );
}

export function Screen() {
  const s = useAppState();
  return (
    <div className="screen" style={s.contrast ? { filter: `contrast(${1 + s.contrast * 0.12}) brightness(${1 - s.contrast * 0.04})` } : undefined}>
      {s.view === "home" && <Home />}
      {s.view === "browse" && <Browse />}
      {s.view === "sorter" && s.doc && <PageSorter />}
      {((s.view === "doc" && s.doc) || s.view === "scratch") && (
        <>
          <TitleBar />
          <PageArea />
        </>
      )}
      <Menus />
      <DialogBox />
      {s.pointer.on && (
        <svg className="tp-pointer" style={{ left: s.pointer.x, top: s.pointer.y }} width="14" height="20" viewBox="0 0 14 20" aria-hidden>
          <path d="M1 1v15l4-4 3 7 2.5-1-3-7h5.5z" fill="#fff" stroke="#000" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      )}
      {s.toast && <div className="screen-toast">{s.toast}</div>}
      {s.off && <div className="screen-off" onPointerDown={() => press("esc")} />}
    </div>
  );
}
