import "server-only";

/**
 * Neutralizes spreadsheet formula injection (CWE-1236 / OWASP CSV Injection)
 * and applies RFC-4180 CSV quoting.
 *
 * Leading `=`, `+`, `-`, `@`, tab (`\t`), or carriage return (`\r`) — including
 * when preceded by leading whitespace or control characters — are prefixed with
 * a single quote (`'`) so spreadsheet engines treat the cell strictly as text.
 */
export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  let str = value === null || value === undefined ? "" : String(value);
  // Strip embedded NUL bytes so downstream CSV parsers never truncate rows.
  str = str.replace(/\0/g, "");
  if (/^[\s\u0000-\u001F]*[=+\-@]/.test(str) || /^[\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvDocument(
  header: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<string | number | boolean | null | undefined>>,
): string {
  return [
    header.map(escapeCsvCell).join(","),
    ...rows.map((r) => r.map(escapeCsvCell).join(",")),
  ].join("\n");
}
