// Screens for documents: My Documents browser, the document title bar with
// page tabs, and the page sorter. Icons are drawn here, not copied.
import { useEffect, useRef } from "react";
import { useAppState } from "../state/store";
import { flatPages } from "../state/documents";
import { AppIcon, Battery } from "./Icons";

export function StatusRight() {
  const { settings } = useAppState();
  return (
    <span className="status-right">
      <span className="angle">{settings.angle === "rad" ? "RAD" : "DEG"}</span>
      <Battery />
    </span>
  );
}

export const docTitle = (doc: { name: string | null; dirty: boolean }) => (doc.dirty ? "*" : "") + (doc.name ?? "Document");

const FolderIcon = ({ open }: { open?: boolean }) => (
  <svg width="16" height="14" viewBox="0 0 16 14" aria-hidden className="fb-icon">
    <path d="M1 3.5h5l1.3 1.5H15V13H1z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
    <path d={open ? "M5 1.5l2 2-2 2" : "M4 1.2l3 2.3"} fill="none" stroke="currentColor" strokeWidth="1.1" />
  </svg>
);

const FileIcon = () => (
  <svg width="16" height="14" viewBox="0 0 16 14" aria-hidden className="fb-icon">
    <path d="M4 1h5.5L12 3.5V13H4z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M9.5 1v2.5H12" fill="none" stroke="currentColor" strokeWidth="1.1" />
  </svg>
);

/** 26K, 1.2M, like the handheld's Size column. */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return bytes > 0 ? "1K" : "0K";
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + "K";
  return (bytes / 1024 / 1024).toFixed(1) + "M";
}

/** Keep the selected row in view when moving with ▲▼. */
function useScrollIntoView(dep: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector(".sel")?.scrollIntoView({ block: "nearest" });
  }, [dep]);
  return ref;
}

export function Browse() {
  const s = useAppState();
  const b = s.browse;
  const list = useScrollIntoView(b.sel + ":" + b.rows.length);
  const sortMark = { name: ["▲", ""], size: ["", "▼"], date: ["", ""] }[b.sort];
  return (
    <div className="browse">
      <div className="fb-bar">
        <span className="fb-title">{s.doc ? docTitle(s.doc) : "My Documents"}</span>
        <Battery />
      </div>
      <div className="fb-head">
        <span className="fb-name">Name</span>
        <span className="fb-sort">{sortMark[0]}</span>
        <span className="fb-size">Size {sortMark[1]}</span>
      </div>
      <div className="fb-list" ref={list}>
        {b.rows.map((r, i) => {
          const isOpenDoc = !r.isDir && s.doc?.path === r.path;
          const cut = b.clipboard?.cut && b.clipboard.path === r.path;
          return (
            <div key={r.path} className={"fb-row" + (i === b.sel ? " sel" : "") + (cut ? " cut" : "")}>
              <span className="fb-mark">{isOpenDoc && s.doc?.dirty ? "*" : ""}</span>
              <span className="fb-name" style={{ paddingLeft: r.depth * 12 }}>
                {r.isDir ? <FolderIcon open={r.open} /> : <FileIcon />}
                <span className="fb-label">{r.name}</span>
              </span>
              <span className="fb-size">{formatSize(r.size)}</span>
            </div>
          );
        })}
        {b.rows.length === 1 && !b.loading && (
          <div className="browse-empty">No documents yet. Press menu for New Document or New Folder.</div>
        )}
      </div>
    </div>
  );
}

/** Dark bar above a document page: ◂ 1.1 1.2 1.3 ▸, the name, RAD, battery, ✕. */
export function DocTitleBar() {
  const s = useAppState();
  const doc = s.doc!;
  const tabs = flatPages(doc);
  const at = tabs.findIndex((t) => t.p === s.cur.p && t.i === s.cur.i);
  const start = Math.max(0, Math.min(at - 1, tabs.length - 3));
  return (
    <div className="doc-bar">
      <span className="tab-arrow">{start > 0 ? "◂" : ""}</span>
      {tabs.slice(start, start + 3).map((t) => (
        <span key={t.page.id} className={"doc-tab" + (t.p === s.cur.p && t.i === s.cur.i ? " cur" : "")}>
          {t.p + 1}.{t.i + 1}
        </span>
      ))}
      <span className="tab-arrow">{start + 3 < tabs.length ? "▸" : ""}</span>
      <span className="doc-name">{docTitle(doc)}</span>
      <StatusRight />
      <span className="close">✕</span>
    </div>
  );
}

/** ctrl+▲: every page as a small tile, grouped by problem. */
export function PageSorter() {
  const s = useAppState();
  const doc = s.doc!;
  const flat = flatPages(doc);
  const ref = useScrollIntoView(s.sorterSel);
  return (
    <>
      <div className="doc-bar">
        <span className="doc-name">{docTitle(doc)}</span>
        <StatusRight />
        <span className="close">✕</span>
      </div>
      <div className="page sorter" ref={ref}>
        {doc.problems.map((pr, p) => (
          <div key={p} className="sorter-problem">
            <div className="sorter-h">Problem {p + 1}</div>
            <div className="sorter-tiles">
              {pr.length === 0 && <div className="sorter-empty">No pages</div>}
              {pr.map((page, i) => {
                const idx = flat.findIndex((x) => x.page.id === page.id);
                const sel = idx === s.sorterSel;
                return (
                  <div key={page.id} className={"sorter-tile" + (sel ? " sel" : "") + (s.sorterGrab === page.id ? " grab" : "")}>
                    <AppIcon app={page.app} size={30} />
                    <span>
                      {p + 1}.{i + 1}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        <div className="sorter-hint">
          {s.sorterGrab ? "◂ ▸ ▴ ▾ move the page · enter to drop" : "enter go to page · click to move · del delete · menu for more"}
        </div>
      </div>
    </>
  );
}
