import katex from "katex";
import { memo } from "react";

const cache = new Map<string, string>();

/** Renders LaTeX with KaTeX; falls back to the plain text if it won't parse. */
export const Tex = memo(function Tex({ tex, fallback }: { tex: string; fallback?: string }) {
  let html = cache.get(tex);
  if (html === undefined) {
    try {
      html = katex.renderToString("\\displaystyle " + tex, { throwOnError: true, displayMode: false });
    } catch {
      html = "";
    }
    cache.set(tex, html);
  }
  if (!html) return <span className="plain">{fallback ?? tex}</span>;
  return <span className="tex" dangerouslySetInnerHTML={{ __html: html }} />;
});
