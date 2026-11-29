const BOM = "\uFEFF"; // lets Excel read UTF-8 (for example Urdu names)
const EOL = "\r\n";
// Cells that a spreadsheet could execute as a formula (OWASP CSV injection).
const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value) {
  if (value === null || value === undefined) return "";
  let text =
    typeof value === "boolean" ? (value ? "Yes" : "No") : String(value);
  if (typeof value === "string" && FORMULA_START.test(text)) text = `'${text}`;
  if (/[",\r\n]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

// columns: [{ key, label }]; rows: objects keyed by column key.
export function toCsv(columns, rows) {
  const lines = [columns.map((column) => csvCell(column.label)).join(",")];
  for (const row of rows) {
    lines.push(columns.map((column) => csvCell(row[column.key])).join(","));
  }
  return BOM + lines.join(EOL) + EOL;
}
