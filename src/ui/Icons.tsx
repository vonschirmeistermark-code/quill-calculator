// Icons drawn for Quill: similar in spirit to the handheld's, not copies.
import type { JSX } from "react";

type P = { size?: number };

const Tile = ({ size = 34, bg, children }: { size?: number; bg: string; children: JSX.Element | JSX.Element[] }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
    <rect x="1" y="1" width="30" height="30" rx="5" fill={bg} />
    <rect x="1" y="1" width="30" height="15" rx="5" fill="#fff" opacity="0.12" />
    {children}
  </svg>
);

export const AppIcon = ({ app, size }: { app: string } & P) => {
  const w = { stroke: "#fff", strokeWidth: 2.2, fill: "none", strokeLinecap: "round" as const };
  switch (app) {
    case "calculator":
      return (
        <Tile size={size} bg="#24346b">
          <path d="M7 10h6M10 7v6M19 10h6M7 21l5 5M12 21l-5 5M19 22h6M19 25.5h6" {...w} />
        </Tile>
      );
    case "graphs":
      return (
        <Tile size={size} bg="#2459d6">
          <path d="M7 7c2 14 4 18 9 18s7-4 9-18" {...w} />
        </Tile>
      );
    case "geometry":
      return (
        <Tile size={size} bg="#3a3fae">
          <path d="M7 25h18L25 7z" {...w} />
          <path d="M21 25v-4h4" {...w} strokeWidth={1.5} />
        </Tile>
      );
    case "lists":
      return (
        <Tile size={size} bg="#1f6f8b">
          <path d="M7 8h18v17H7zM7 14h18M7 19.5h18M13 8v17M19 8v17" {...w} strokeWidth={1.6} />
        </Tile>
      );
    case "data":
      return (
        <Tile size={size} bg="#5d2a91">
          <path d="M9 25V15M14 25V9M19 25V13M24 25V18" {...w} strokeWidth={3} strokeLinecap="butt" />
        </Tile>
      );
    case "notes":
      return (
        <Tile size={size} bg="#d2493a">
          <path d="M9 7h14v18H9zM12 12h8M12 16h8M12 20h5" {...w} strokeWidth={1.8} />
        </Tile>
      );
    case "python":
      return (
        <Tile size={size} bg="#1f8a5b">
          <path d="M13 7h6M14 7v6l-6 11h16l-6-11V7" {...w} strokeWidth={1.8} />
          <path d="M11 20h10" {...w} strokeWidth={1.4} />
        </Tile>
      );
    default:
      return <Tile size={size} bg="#777">{<g />}</Tile>;
  }
};

/** Small glyphs for the left edge of menus. */
export const MenuGlyph = ({ name }: { name?: string }) => {
  const t: Record<string, string> = {
    actions: "⚡",
    number: "½",
    algebra: "x=",
    calculus: "∫",
    probability: "⚄",
    statistics: "x̄",
    matrix: "[ ]",
    finance: "$€",
    file: "🗎",
    edit: "✎",
    view: "◫",
    insert: "⊕",
    layout: "▤",
    settings: "⚙",
    graphentry: "ƒ",
    zoom: "⌕",
    trace: "⌇",
    analyse: "⋰",
    table: "▦",
  };
  if (name && ["calculator", "graphs", "geometry", "lists", "data", "notes", "python"].includes(name))
    return <AppIcon app={name} size={16} />;
  return <span className="glyph">{name ? (t[name] ?? "") : ""}</span>;
};

export const HomeIcon = () => (
  <svg width="18" height="16" viewBox="0 0 18 16" aria-hidden>
    <path d="M2 8L9 2l7 6M4 7v7h4v-4h2v4h4V7" fill="none" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

export const Battery = () => (
  <svg width="11" height="17" viewBox="0 0 11 17" aria-hidden>
    <rect x="1" y="2.5" width="9" height="13.5" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
    <rect x="3.5" y="0.5" width="4" height="2" fill="currentColor" />
    <rect x="2.5" y="5" width="6" height="9.5" fill="#3cb043" />
    <path d="M6.5 6L3.8 10h2.4L4.6 13.5" stroke="#fff" strokeWidth="0.9" fill="none" />
  </svg>
);

/** The scratchpad key's glyph: a little calculator page. */
export const PadGlyph = () => (
  <svg width="20" height="16" viewBox="0 0 20 16" aria-hidden>
    <rect x="3" y="1" width="14" height="14" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
    <path d="M6 5h8M6 8.5h2M9 8.5h2M12 8.5h2M6 11.5h2M9 11.5h2M12 11.5h2" stroke="currentColor" strokeWidth="1.6" />
  </svg>
);

export const CatalogGlyph = () => (
  <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden>
    <path d="M9 3C7 1.5 4 1.2 1.5 2v10c2.5-.8 5.5-.5 7.5 1 2-1.5 5-1.8 7.5-1V2C14 1.2 11 1.5 9 3zM9 3v10" fill="none" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);

export const TemplatesGlyph = () => (
  <svg width="20" height="14" viewBox="0 0 20 14" aria-hidden>
    <rect x="1" y="2" width="5" height="4" fill="none" stroke="currentColor" strokeWidth="1.2" />
    <rect x="1" y="8" width="5" height="4" fill="none" stroke="currentColor" strokeWidth="1.2" />
    <path d="M8 1v12" stroke="currentColor" strokeWidth="1.2" />
    <rect x="10" y="2" width="4" height="4" fill="none" stroke="currentColor" strokeWidth="1.2" />
    <rect x="15" y="2" width="4" height="4" fill="none" stroke="currentColor" strokeWidth="1.2" />
    <rect x="12" y="8" width="5" height="4" fill="none" stroke="currentColor" strokeWidth="1.2" />
  </svg>
);
