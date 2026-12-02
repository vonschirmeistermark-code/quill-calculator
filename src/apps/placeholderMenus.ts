import type { MenuItem } from "../state/model";

const later: MenuItem[] = [{ label: "Coming in the next phase", disabled: true }];

/** The Graphs menu, laid out like the handheld's; filled in with the Graphs app. */
export function graphsMenu(): MenuItem[] {
  return [
    { label: "Actions", icon: "actions", sub: later },
    { label: "View", icon: "view", sub: later },
    { label: "Graph Entry/Edit", icon: "graphentry", sub: later },
    { label: "Window/Zoom", icon: "zoom", sub: later },
    { label: "Trace", icon: "trace", sub: later },
    { label: "Analyse Graph", icon: "analyse", sub: later },
    { label: "Table", icon: "table", sub: later },
    { label: "Settings…", icon: "settings", disabled: true },
  ];
}
