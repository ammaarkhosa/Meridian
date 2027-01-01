import assert from "node:assert/strict";
import test from "node:test";

import { buildCsvDocument, escapeCsvCell } from "../src/server/lib/csv";

test("CSV cell escaping neutralizes leading formula characters and whitespace bypasses", () => {
  const dangerous = [
    "=SUM(A1:A10)",
    "+cmd|' /C calc'!A0",
    "-2+3+cmd|' /C calc'!A0",
    "@SUM(1+1)*cmd|' /C calc'!A0",
    "\t=1+1",
    "\r=1+1",
    '  =HYPERLINK("https://evil.example")',
    '\n=IMPORTXML("https://evil.example","//a")',
  ];

  for (const payload of dangerous) {
    const escaped = escapeCsvCell(payload);
    const unquoted =
      escaped.startsWith('"') && escaped.endsWith('"')
        ? escaped.slice(1, -1).replaceAll('""', '"')
        : escaped;
    assert.ok(
      unquoted.startsWith("'"),
      `Expected formula payload to be neutralized with leading quote: ${JSON.stringify(payload)} -> ${JSON.stringify(escaped)}`,
    );
  }
});

test("CSV escaping strips NUL bytes and preserves RFC-4180 quoting on ordinary values", () => {
  assert.equal(escapeCsvCell(null), "");
  assert.equal(escapeCsvCell(undefined), "");
  assert.equal(escapeCsvCell("Meridian Core"), "Meridian Core");
  assert.equal(escapeCsvCell(125.5), "125.5");
  assert.equal(escapeCsvCell('Acme, "North" Ops'), '"Acme, ""North"" Ops"');
  assert.equal(escapeCsvCell("line1\nline2"), '"line1\nline2"');
  assert.equal(escapeCsvCell("clean\0text"), "cleantext");

  const doc = buildCsvDocument(["Name", "Formula"], [["Normal, Inc", "=1+1"]]);
  assert.equal(doc, 'Name,Formula\n"Normal, Inc",\'=1+1');
});
