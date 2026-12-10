export function csvCell(value: string | number): string {
  return `"${String(value).replace(/"/g, '""')}"`;
}

// Spreadsheets run a cell that starts with one of these as a formula.
const FORMULA_START = /^[=+\-@\t\r]/;

/** A cell for typed text. Numbers use csvCell, so negative ones stay numbers. */
export function csvTextCell(value: string): string {
  return csvCell(FORMULA_START.test(value) ? `'${value}` : value);
}
