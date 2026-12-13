type Literal = { value: string };
export type CsvCell = string | number | bigint | Literal | null | undefined;

export function csvLiteral(value: string | null): Literal | null {
  return value === null ? null : { value };
}

function cell(value: CsvCell) {
  let text = typeof value === "object" ? (value?.value ?? "Unknown") : String(value ?? "Unknown");
  // Quoting keeps separators inside the cell. The apostrophe protects formula-like text on import.
  // Spreadsheet applications can remove that protection when saving and reopening a file.
  if (typeof value === "string" && /^\s*[=+@＝＋－＠−\p{Cc}\p{Cf}-]/u.test(value))
    text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function serializeCsv(headers: string[], rows: Iterable<CsvCell[]>) {
  const lines = [serializeCsvRow(headers)];
  for (const row of rows) lines.push(serializeCsvRow(row));
  return lines.join("");
}

export function serializeCsvRow(row: CsvCell[]) {
  return row.map(cell).join(",") + "\r\n";
}
