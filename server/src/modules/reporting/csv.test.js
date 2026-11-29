import test from "node:test";
import assert from "node:assert/strict";
import { csvCell, toCsv } from "./csv.js";

test("plain values, null, numbers and booleans", () => {
  assert.equal(csvCell("abc"), "abc");
  assert.equal(csvCell(null), "");
  assert.equal(csvCell(undefined), "");
  assert.equal(csvCell(42), "42");
  assert.equal(csvCell(0), "0");
  assert.equal(csvCell(true), "Yes");
  assert.equal(csvCell(false), "No");
});

test("commas, quotes and line breaks are quoted per RFC 4180", () => {
  assert.equal(csvCell("a,b"), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell("line1\nline2"), '"line1\nline2"');
  assert.equal(csvCell("a\r\nb"), '"a\r\nb"');
});

test("text that a spreadsheet could run as a formula is neutralized", () => {
  for (const text of ["=1+1", "+1", "-1+2", "@SUM(A1)", "\tcmd", "\rcmd"]) {
    assert.ok(
      csvCell(text).includes(`'${text}`.replace(/[\r\n]/g, "")) ||
        csvCell(text).startsWith(`"'`) ||
        csvCell(text).startsWith("'"),
      text,
    );
    assert.doesNotMatch(csvCell(text), /^[=+\-@]/);
  }
  assert.equal(csvCell("=1+1"), "'=1+1");
  // Numbers and ordinary dates are untouched.
  assert.equal(csvCell(-5), "-5");
  assert.equal(csvCell("2026-12-01"), "2026-12-01");
});

test("Urdu text is preserved and the file starts with a UTF-8 BOM and ends with CRLF", () => {
  const csv = toCsv([{ key: "name", label: "Name" }], [{ name: "علی رضا" }]);
  assert.equal(csv, "\uFEFFName\r\nعلی رضا\r\n");
});

test("header, row order and missing keys", () => {
  const columns = [
    { key: "a", label: "A" },
    { key: "b", label: "B, label" },
  ];
  const csv = toCsv(columns, [{ a: 1, b: "x" }, { a: 2 }]);
  assert.equal(csv, '\uFEFFA,"B, label"\r\n1,x\r\n2,\r\n');
  assert.equal(toCsv(columns, []), '\uFEFFA,"B, label"\r\n');
});
