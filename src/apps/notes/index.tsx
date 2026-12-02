import { type JSX, useEffect, useState } from "react";
import type { AppModule } from "../types";
import type { MenuItem } from "../../state/model";
import { currentPage, getState, updatePageState, useAppState } from "../../state/store";
import { evalInProblem } from "../../state/vars";
import { Tex } from "../../ui/Tex";
import "./notes.css";

// Notes: free text with Maths Boxes. A maths box is stored in the text as
// ⟦expression⟧ and shows its answer next to it, worked out by the engine.

export type NotesState = { text: string; cursor: number };
const OPEN = "⟦";
const CLOSE = "⟧";

const newNotes = (): NotesState => ({ text: "", cursor: 0 });
const set = (fn: (s: NotesState) => NotesState) => updatePageState<NotesState>(fn);
const st = () => currentPage()?.state as NotesState;

function insert(t: string, back = 0) {
  set((s) => ({ text: s.text.slice(0, s.cursor) + t + s.text.slice(s.cursor), cursor: s.cursor + t.length - back }));
}

function lineStart(text: string, i: number) {
  return text.lastIndexOf("\n", i - 1) + 1;
}

function moveVertical(dir: -1 | 1) {
  set((s) => {
    const start = lineStart(s.text, s.cursor);
    const col = s.cursor - start;
    if (dir < 0) {
      if (start === 0) return { ...s, cursor: 0 };
      const prevStart = lineStart(s.text, start - 1);
      return { ...s, cursor: Math.min(prevStart + col, start - 1) };
    }
    const end = s.text.indexOf("\n", s.cursor);
    if (end < 0) return { ...s, cursor: s.text.length };
    const nextEnd = s.text.indexOf("\n", end + 1);
    return { ...s, cursor: Math.min(end + 1 + col, nextEnd < 0 ? s.text.length : nextEnd) };
  });
}

function notesKey(key: string) {
  const s = st();
  if (!s) return;
  if (key.startsWith("ins:")) return insert(key.slice(4));
  switch (key) {
    case "enter":
    case "ret":
      return insert("\n");
    case "left":
      return set((x) => ({ ...x, cursor: Math.max(0, x.cursor - 1) }));
    case "right":
      return set((x) => ({ ...x, cursor: Math.min(x.text.length, x.cursor + 1) }));
    case "up":
      return moveVertical(-1);
    case "down":
      return moveVertical(1);
    case "del":
      return set((x) => (x.cursor === 0 ? x : { text: x.text.slice(0, x.cursor - 1) + x.text.slice(x.cursor), cursor: x.cursor - 1 }));
    case "neg":
      return insert("-");
    case "pi":
      return insert("π");
    case "tab":
      return insert("  ");
    case "approx":
    case "templates":
      return insert(OPEN + CLOSE, 1); // ctrl+enter or templates: new maths box
  }
}

function notesMenu(): MenuItem[] {
  return [
    {
      label: "Templates",
      icon: "layout",
      sub: [
        { label: "Q&A", run: () => insert("Q: \n\nA: ") },
        { label: "Proof", run: () => insert("Given:\n\nProve:\n\nStatements | Reasons\n") },
        { label: "Equation Solving", run: () => insert("Solve: " + OPEN + CLOSE, 1) },
      ],
    },
    {
      label: "Insert",
      icon: "insert",
      sub: [
        { label: "Maths Box", run: () => insert(OPEN + CLOSE, 1) },
        { label: "Date", run: () => insert(new Date().toLocaleDateString("en-GB")) },
      ],
    },
    {
      label: "Format",
      icon: "edit",
      sub: [{ label: "Clear Page", run: () => set(() => newNotes()) }],
    },
  ];
}

type Answers = Record<string, { tex?: string; err?: string }>;

function NotesView({ page, active }: { page: { state: NotesState }; active: boolean }) {
  const { settings } = useAppState();
  const s = page.state;
  const [answers, setAnswers] = useState<Answers>({});

  // work out any maths box answers we have not seen yet (only when the cursor is outside it)
  useEffect(() => {
    const boxes = [...s.text.matchAll(/⟦([^⟧]*)⟧/g)];
    const todo = boxes
      .filter((m) => {
        const start = m.index!;
        const end = start + m[0].length;
        return m[1].trim() && !(s.cursor > start && s.cursor < end) && !answers[m[1]];
      })
      .map((m) => m[1]);
    if (!todo.length) return;
    let cancelled = false;
    (async () => {
      const got: Answers = {};
      for (const e of todo) {
        const r = await evalInProblem(e, getState().settings);
        got[e] = r.ok ? { tex: r.outputLatex } : { err: r.error };
      }
      if (!cancelled) setAnswers((a) => ({ ...a, ...got }));
    })();
    return () => {
      cancelled = true;
    };
  }, [s.text, s.cursor, settings]);

  // split the text into plain runs and maths boxes, keeping character positions for the caret
  const parts: JSX.Element[] = [];
  const caret = <span key="caret" className="caret" />;
  let i = 0;
  const pushText = (from: number, to: number) => {
    if (active && s.cursor >= from && s.cursor <= to && !(s.cursor === to && to !== s.text.length && s.text[to] === OPEN)) {
      parts.push(<span key={"t" + from}>{s.text.slice(from, s.cursor)}</span>, <span key={"c" + from} className="caret" />, <span key={"u" + from}>{s.text.slice(s.cursor, to)}</span>);
    } else parts.push(<span key={"t" + from}>{s.text.slice(from, to)}</span>);
  };
  const re = /⟦([^⟧]*)⟧/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s.text))) {
    pushText(i, m.index);
    const inner0 = m.index + 1;
    const inner1 = inner0 + m[1].length;
    const editing = active && s.cursor >= inner0 && s.cursor <= inner1;
    const ans = answers[m[1]];
    parts.push(
      <span key={"b" + m.index} className={"n-box" + (editing ? " editing" : "")}>
        {editing ? (
          <>
            {m[1].slice(0, s.cursor - inner0)}
            {caret}
            {m[1].slice(s.cursor - inner0)}
          </>
        ) : (
          m[1] || " "
        )}
        {!editing && ans && (
          <span className={"n-ans" + (ans.err ? " err" : "")}>
            {" → "}
            {ans.tex ? <Tex tex={ans.tex} /> : ans.err}
          </span>
        )}
      </span>,
    );
    i = m.index + m[0].length;
  }
  pushText(i, s.text.length);

  return (
    <div className="notes">
      <div className="n-text">{parts}</div>
      {s.text === "" && <div className="n-hint">Type notes here. ctrl+enter (⌘Return) inserts a Maths Box.</div>}
    </div>
  );
}

export const notesApp: AppModule<NotesState> = {
  id: "notes",
  name: "Notes",
  newState: newNotes,
  View: NotesView,
  onKey: (key) => notesKey(key),
  menu: () => notesMenu(),
};
