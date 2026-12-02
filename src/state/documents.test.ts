import { beforeEach, describe, expect, it, vi } from "vitest";

// store.ts reads localStorage when it loads
const mem = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
});
vi.mock("../apps/registry", () => ({
  APP_MODULES: {},
  newPage: (app: string) => ({ id: Math.random().toString(36).slice(2), app, state: { app } }),
}));
vi.mock("../engine/scope", () => ({ resetScope: () => {} }));

const { getState, setState } = await import("./store");
const D = await import("./documents");
const { DocumentFiles, MemoryBackend } = await import("../documents/files");

const labels = () => D.flatPages(getState().doc!).map((x) => `${x.p + 1}.${x.i + 1}:${x.page.app}`);
const answerDialog = async (value: string) => {
  const d = getState().dialog!;
  if (d.kind !== "prompt") throw new Error("expected prompt, got " + d.kind);
  setState((s) => ({ ...s, dialog: null }));
  await d.onOk(value);
};

beforeEach(() => {
  D.setDocFiles(new DocumentFiles(new MemoryBackend()));
  setState((s) => ({ ...s, doc: null, view: "home", menu: null, dialog: null }));
});

describe("pages and problems", () => {
  it("inserts pages after the current one and new problems after the current problem", () => {
    D.newDocWithApp("calculator");
    D.insertPage("graphs");
    D.insertProblem();
    D.insertPage("notes");
    expect(labels()).toEqual(["1.1:calculator", "1.2:graphs", "2.1:notes"]);
    expect(getState().doc!.problemVars).toHaveLength(2);
    D.switchPage(-1);
    expect(getState().cur).toEqual({ p: 0, i: 1 });
  });

  it("deleting the last page of a problem removes the problem, undo brings it back", () => {
    D.newDocWithApp("calculator");
    D.insertProblem();
    D.insertPage("graphs");
    D.deletePage();
    expect(labels()).toEqual(["1.1:calculator"]);
    D.undoDoc();
    expect(labels()).toEqual(["1.1:calculator", "2.1:graphs"]);
    D.redoDoc();
    expect(labels()).toEqual(["1.1:calculator"]);
  });

  it("moves pages between problems", () => {
    D.newDocWithApp("calculator");
    D.insertPage("graphs");
    D.insertProblem();
    D.insertPage("notes");
    D.movePage({ p: 0, i: 0 }, { p: 1, i: 1 });
    expect(labels()).toEqual(["1.1:graphs", "2.1:notes", "2.2:calculator"]);
    expect(getState().cur).toEqual({ p: 1, i: 1 });
  });

  it("copy and paste a page", () => {
    D.newDocWithApp("calculator");
    D.copyPage();
    D.pastePage();
    const pages = getState().doc!.problems[0];
    expect(pages).toHaveLength(2);
    expect(pages[0].id).not.toBe(pages[1].id);
  });
});

describe("saving", () => {
  it("save as, then reopen with variables", async () => {
    D.newDocWithApp("calculator");
    setState((s) => ({ ...s, doc: { ...s.doc!, problemVars: [{ a: "3/4" }] } }));
    D.saveDoc();
    await answerDialog("Homework");
    const doc = getState().doc!;
    expect(doc.path).toBe("/My Documents/Homework.qdoc");
    expect(doc.dirty).toBe(false);
    expect(doc.name).toBe("Homework");
    setState((s) => ({ ...s, doc: null }));
    await D.openDocPath("/My Documents/Homework.qdoc");
    expect(getState().doc!.problemVars).toEqual([{ a: "3/4" }]);
    expect(labels()).toEqual(["1.1:calculator"]);
    expect(D.recentPaths()[0]).toBe("/My Documents/Homework.qdoc");
  });

  it("asks before replacing an existing file", async () => {
    D.newDocWithApp("calculator");
    D.saveDocAs();
    await answerDialog("A");
    D.newDocWithApp("graphs");
    D.saveDocAs();
    await answerDialog("A");
    expect(getState().dialog?.kind).toBe("confirm");
  });
});
