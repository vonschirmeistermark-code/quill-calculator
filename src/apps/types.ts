// How an app (Calculator, Graphs, Geometry…) plugs into the Quill shell.
//
// The shell owns the device frame, the keypad, Home, menus, dialogs and the
// document/page structure. An app owns what is drawn inside its page and
// what the keys do there. Page state is plain JSON so documents can be saved.
import type { JSX } from "react";
import type { MenuItem, Page } from "../state/model";

export type AppModule<S = unknown> = {
  id: string; // "calculator", "graphs", …
  name: string; // "Graphs"
  /** Fresh state for a new page of this app (plain JSON). */
  newState(): S;
  /** Draws the page inside the screen (below the title bar). */
  View(props: { page: Page<S>; active: boolean }): JSX.Element;
  /**
   * Handles a key the shell did not use. Keys are strings: "enter", "esc",
   * "tab", "up", "down", "left", "right", "click", "del", "clear", "var",
   * "approx" (ctrl+enter), "trig", "templates", "catalog", "neg", "pi",
   * "punct", or "ins:<text>" to type text (digits, letters, operators).
   * Change your page with updatePageState() from state/store.
   */
  onKey(key: string, page: Page<S>): void;
  /** Items for the menu key (numbered 1, 2, 3… automatically). */
  menu(page: Page<S>): MenuItem[];
};
