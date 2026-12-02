import type { AppModule } from "./types";
import type { AppId, Page } from "../state/model";
import { uid } from "../state/model";
import { calculatorApp } from "./calculator";
import { graphsApp } from "./graphs";
import { placeholderApp } from "./placeholder";

/** Every app the shell knows. To add one, write an AppModule and list it here. */
export const APP_MODULES: Record<AppId, AppModule<any>> = {
  calculator: calculatorApp,
  graphs: graphsApp,
  geometry: placeholderApp("geometry", "Geometry"),
  lists: placeholderApp("lists", "Lists & Spreadsheet"),
  data: placeholderApp("data", "Data & Statistics"),
  notes: placeholderApp("notes", "Notes"),
  python: placeholderApp("python", "Python"),
};

export const newPage = (app: AppId): Page => ({ id: uid(), app, state: APP_MODULES[app].newState() });
