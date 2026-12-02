export type Col = { name: string; formula: string; cells: string[] };

export type ListsState = {
  cols: Col[]; // A, B, C… (grows as needed)
  r: number; // -2 = name row, -1 = formula row, 0… = cells
  c: number;
  edit: string | null; // text being typed into the selected cell
  top: number; // first visible data row
  left: number; // first visible column
};

export const VIS_ROWS = 9;
export const VIS_COLS = 4;
export const MAX_COLS = 26;

export const colLetter = (c: number) => String.fromCharCode(65 + c);
export const newCol = (): Col => ({ name: "", formula: "", cells: [] });
export const newLists = (): ListsState => ({
  cols: Array.from({ length: 6 }, newCol),
  r: 0,
  c: 0,
  edit: null,
  top: 0,
  left: 0,
});
