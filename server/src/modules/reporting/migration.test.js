import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// Static checks on the SQL text only. Behaviour against PostgreSQL is covered by
// reporting.integration.test.js.
const sql = fs.readFileSync(
  new URL("../../database/migrations/017_reports.sql", import.meta.url),
  "utf8",
);
const code = sql.replace(/--.*$/gm, "");

test("reporting owns no tables and changes no schema", () => {
  assert.doesNotMatch(
    code,
    /CREATE TABLE|ALTER TABLE|DROP |CREATE INDEX|CREATE FUNCTION|CREATE TRIGGER/i,
  );
  assert.doesNotMatch(code, /\bGRANT\b|\bREVOKE\b/i);
});

test("both capabilities are registered and assigned to the three baseline roles only", () => {
  assert.match(code, /'view-reports'/);
  assert.match(code, /'export-reports'/);
  assert.match(
    code,
    /r\.role_key IN \('admin', 'administrative_staff', 'transportation_manager'\)/,
  );
  for (const excluded of ["driver", "applicant", "passenger"]) {
    assert.doesNotMatch(code, new RegExp(excluded));
  }
  assert.match(code, /ON CONFLICT/);
});
