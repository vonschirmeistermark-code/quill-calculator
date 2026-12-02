import type { AppModule } from "./types";
import type { AppId, Page } from "../state/model";
import { uid } from "../state/model";
import { calculatorApp } from "./calculator";
import { graphsApp } from "./graphs";
import { listsApp } from "./lists";
import { dataApp } from "./data";
import { notesApp } from "./notes";
import { geometryApp } from "./geometry";
import { placeholderApp } from "./placeholder";

/** Every app the shell knows. To add one, write an AppModule and list it here. */
export const APP_MODULES: Record<AppId, AppModule<any>> = {
  calculator: calculatorApp,
  graphs: graphsApp,
  geometry: geometryApp,
  lists: listsApp,
  data: dataApp,
  notes: notesApp,
  python: placeholderApp("python", "Python"),
};

export const newPage = (app: AppId): Page => ({ id: uid(), app, state: APP_MODULES[app].newState() });
