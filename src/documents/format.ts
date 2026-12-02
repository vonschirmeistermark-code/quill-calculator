// Document file format: UTF-8 JSON with a small header so it can be migrated later.
// Files end in .qdoc and live in ~/Documents/Quill (see files.ts).
import { APPS, type AppId, type Doc, type Page, uid } from "../state/model";

export const DOC_EXT = ".qdoc";
const MAGIC = "quill-document";
export const FORMAT_VERSION = 1;

export class FormatError extends Error {}

type DocFile = {
  magic: string;
  formatVersion: number;
  problems: Page[][];
  problemVars?: Record<string, string>[];
  modified: string;
};

export function serialize(doc: Doc): string {
  const file: DocFile = {
    magic: MAGIC,
    formatVersion: FORMAT_VERSION,
    problems: doc.problems,
    problemVars: doc.problemVars,
    modified: new Date().toISOString(),
  };
  return JSON.stringify(file);
}

const KNOWN_APPS = new Set<string>(APPS.map((a) => a.id));

/** Read a file's text into a Doc. Name and path are filled in by the caller. */
export function parse(text: string): Omit<Doc, "name" | "dirty"> {
  let raw: any;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new FormatError("This file is damaged or is not a document.");
  }
  if (!raw || raw.magic !== MAGIC) throw new FormatError("This file is not a Quill document.");
  if (typeof raw.formatVersion !== "number" || raw.formatVersion > FORMAT_VERSION)
    throw new FormatError("This document was made by a newer version of Quill.");
  const problems: Page[][] = (Array.isArray(raw.problems) ? raw.problems : []).map((pr: any) =>
    (Array.isArray(pr) ? pr : [])
      .filter((g: any) => g && KNOWN_APPS.has(g.app))
      .map((g: any) => ({ id: typeof g.id === "string" ? g.id : uid(), app: g.app as AppId, state: g.state ?? null })),
  );
  if (problems.length === 0) problems.push([]);
  const vars = Array.isArray(raw.problemVars) ? raw.problemVars : [];
  const problemVars = problems.map((_, i) => (vars[i] && typeof vars[i] === "object" ? { ...vars[i] } : {}));
  return { id: uid(), problems, problemVars };
}

/** "/Users/me/Documents/Quill/Homework 3.qdoc" -> "Homework 3" */
export function nameFromPath(path: string): string {
  const base = path.split(/[\\/]/).pop() ?? path;
  return base.endsWith(DOC_EXT) ? base.slice(0, -DOC_EXT.length) : base;
}

/** Returns an error message, or null when the name is fine for a Mac file name. */
export function validateFileName(name: string): string | null {
  const n = name.trim();
  if (!n) return "Enter a name.";
  if (n.length > 64) return "Name is too long.";
  if (/[/\\:*?"<>|]/.test(n)) return 'Name cannot contain / \\ : * ? " < > |';
  if (n.startsWith(".")) return "Name cannot start with a dot.";
  return null;
}
