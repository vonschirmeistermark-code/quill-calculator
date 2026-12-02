import type { AppModule } from "./types";
import { AppIcon } from "../ui/Icons";
import { graphsMenu } from "./placeholderMenus";

/** Stand-in for apps that are not built yet. */
export function placeholderApp(id: string, name: string): AppModule<Record<string, never>> {
  return {
    id,
    name,
    newState: () => ({}),
    View: () => (
      <div className="placeholder">
        <AppIcon app={id} size={56} />
        <p>{name}</p>
        <small>Coming in a later phase</small>
      </div>
    ),
    onKey: () => {},
    menu: () =>
      id === "graphs"
        ? graphsMenu()
        : [{ label: "Actions", icon: "actions", sub: [{ label: "Coming in a later phase", disabled: true }] }],
  };
}
