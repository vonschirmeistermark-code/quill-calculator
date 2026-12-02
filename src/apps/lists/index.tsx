import type { AppModule } from "../types";
import { colLetter, type ListsState, newLists, VIS_COLS, VIS_ROWS } from "./model";
import { listsKey, listsMenu } from "./logic";
import "./lists.css";

function ListsView({ page, active }: { page: { state: ListsState }; active: boolean }) {
  const s = page.state;
  const cols = Array.from({ length: VIS_COLS }, (_, k) => s.left + k);
  const rows = Array.from({ length: VIS_ROWS }, (_, k) => s.top + k);
  const cell = (r: number, c: number) => {
    const col = s.cols[c];
    const text = !col ? "" : r === -2 ? col.name : r === -1 ? col.formula : (col.cells[r] ?? "");
    const sel = s.r === r && s.c === c;
    return (
      <td key={c} className={(sel ? "sel" : "") + (r === -1 ? " formula" : "") + (r >= 0 && isNaN(Number(text)) ? " text" : "")}>
        {sel && s.edit !== null ? (
          <span className="ls-edit">
            {s.edit}
            {active && <span className="caret" />}
          </span>
        ) : (
          text
        )}
      </td>
    );
  };
  const curCol = s.cols[s.c];
  const ref = s.r === -2 ? `${colLetter(s.c)} name` : s.r === -1 ? `${colLetter(s.c)}=` : `${colLetter(s.c)}${s.r + 1}`;
  const value = s.r >= 0 ? (curCol?.cells[s.r] ?? "") : s.r === -1 ? (curCol?.formula ?? "") : (curCol?.name ?? "");
  return (
    <div className="lists">
      <table>
        <thead>
          <tr>
            <th className="corner" />
            {cols.map((c) => (
              <th key={c} className={c === s.c ? "cur" : ""}>
                {colLetter(c)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="namerow">
            <th />
            {cols.map((c) => cell(-2, c))}
          </tr>
          <tr className="formularow">
            <th>=</th>
            {cols.map((c) => cell(-1, c))}
          </tr>
          {rows.map((r) => (
            <tr key={r}>
              <th className={r === s.r ? "cur" : ""}>{r + 1}</th>
              {cols.map((c) => cell(r, c))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="ls-status">
        <b>{ref}</b> {value}
      </div>
    </div>
  );
}

export const listsApp: AppModule<ListsState> = {
  id: "lists",
  name: "Lists & Spreadsheet",
  newState: newLists,
  View: ListsView,
  onKey: (key) => listsKey(key),
  menu: () => listsMenu(),
};
