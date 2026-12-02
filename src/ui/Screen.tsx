import { APP_MODULES } from "../apps/registry";
import { APPS } from "../state/model";
import { DIGIT_CHOICES, HOME_ICONS, menuKey, press } from "../state/actions";
import { currentPage, savedDocs, useAppState } from "../state/store";
import { AppIcon, Battery, HomeIcon, MenuGlyph } from "./Icons";

function StatusRight() {
  const { settings } = useAppState();
  return (
    <span className="status-right">
      <span className="angle">{settings.angle === "rad" ? "RAD" : "DEG"}</span>
      <Battery />
    </span>
  );
}

function Home() {
  const s = useAppState();
  const sel = s.homeSel;
  const docName = s.doc ? (s.doc.dirty ? "*" : "") + (s.doc.name ?? "Unsaved") : null;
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
          <div key={id} className={"home-icon" + (sel === id ? " sel" : "")}>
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

function Browse() {
  const s = useAppState();
  const docs = savedDocs();
  return (
    <div className="browse">
      <div className="doc-bar">
        <span className="doc-name">My Documents</span>
        <StatusRight />
      </div>
      <div className="browse-head">
        <span>Name</span>
        <span>Pages</span>
      </div>
      <div className="browse-list">
        {docs.length === 0 && <div className="browse-empty">No saved documents yet. Press menu for New Document.</div>}
        {docs.map((d, i) => (
          <div key={d.id} className={"browse-row" + (i === s.browseSel ? " sel" : "")}>
            <span>🗎 {d.name}</span>
            <span>{d.problems.flat().length}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function TitleBar() {
  const s = useAppState();
  if (s.view === "scratch") {
    return (
      <div className="pad-bar">
        {s.scratch.pages.map((p, i) => (
          <span key={p.id} className={"pad-tab" + (i === s.scratch.current ? " cur" : "")}>
            <AppIcon app={p.app} size={15} />
          </span>
        ))}
        <span className="pad-title">Scratchpad</span>
        <StatusRight />
        <span className="close">✕</span>
      </div>
    );
  }
  const doc = s.doc!;
  const tabs = doc.problems.flatMap((pr, p) => pr.map((_, i) => ({ p, i })));
  const at = tabs.findIndex((t) => t.p === s.cur.p && t.i === s.cur.i);
  const start = Math.max(0, Math.min(at - 1, tabs.length - 3));
  return (
    <div className="doc-bar">
      <span className="tab-arrow">{start > 0 ? "◂" : ""}</span>
      {tabs.slice(start, start + 3).map((t) => (
        <span key={`${t.p}.${t.i}`} className={"doc-tab" + (t.p === s.cur.p && t.i === s.cur.i ? " cur" : "")}>
          {t.p + 1}.{t.i + 1}
        </span>
      ))}
      <span className="tab-arrow">{start + 3 < tabs.length ? "▸" : ""}</span>
      <span className="doc-name">
        {doc.dirty ? "*" : ""}
        {doc.name ?? "Unsaved"}
      </span>
      <StatusRight />
      <span className="close">✕</span>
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
        <span key={l} className={"dlg-btn" + (i === sel ? " sel" : "")}>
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
            <div key={f.label} className="set-row">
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
            <div key={k} className="set-row">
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
    <div className="screen">
      {s.view === "home" && <Home />}
      {s.view === "browse" && <Browse />}
      {(s.view === "doc" || s.view === "scratch") && (
        <>
          <TitleBar />
          <PageArea />
        </>
      )}
      <Menus />
      <DialogBox />
    </div>
  );
}
