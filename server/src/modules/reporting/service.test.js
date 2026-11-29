import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { REPORT_TYPES } from "./index.js";
import { businessDateOf, exportReport, runReport } from "./service.js";

// Unit tests with fake module read interfaces. Behaviour against PostgreSQL is
// covered by reporting.integration.test.js.
const bus = (id, o = {}) => ({
  id: String(id),
  busNumber: `B-${id}`,
  seatingCapacity: 40,
  status: "active",
  requiredLicenseCategory: "HTV",
  defaultRouteId: null,
  defaultDriverId: null,
  isArchived: false,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-02T00:00:00Z"),
  ...o,
});

function listBusesFrom(items) {
  const calls = [];
  const fn = async (q) => {
    calls.push(q);
    const all = items.filter(
      (b) =>
        (q.archived === "all" || (q.archived === "true") === b.isArchived) &&
        (!q.status || b.status === q.status),
    );
    const page = Number(q.page),
      limit = Number(q.limit);
    return {
      items: all.slice((page - 1) * limit, page * limit),
      page,
      limit,
      total: all.length,
    };
  };
  fn.calls = calls;
  return fn;
}

const THIRTY = Array.from({ length: 30 }, (_, i) =>
  bus(i + 1, { status: i % 3 === 0 ? "inactive" : "active" }),
);
const sources = () => ({ listBuses: listBusesFrom(THIRTY) });
const dataLines = (csv) => csv.split("\r\n").slice(1, -1);

test("the module exposes exactly the seven report types", () => {
  assert.deepEqual([...REPORT_TYPES].sort(), [
    "conflicts",
    "drivers",
    "fleet",
    "fuel",
    "maintenance",
    "recruitment",
    "schedules",
  ]);
});

test("runReport pages the rows but summarises the whole filtered set", async () => {
  const result = await runReport(
    "fleet",
    { page: "2", limit: "10" },
    { sources: sources() },
  );
  assert.equal(result.type, "fleet");
  assert.equal(result.title, "Fleet report");
  assert.deepEqual([result.page, result.limit, result.total], [2, 10, 30]);
  assert.deepEqual(
    result.rows.map((r) => r.busId),
    ["11", "12", "13", "14", "15", "16", "17", "18", "19", "20"],
  );
  assert.equal(result.summary.total, 30);
  assert.equal(result.summary.totalSeats, 1200);
  assert.match(result.asOf, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(result.columns[0].key, "busId");
  assert.deepEqual(result.filters, { archived: "false" });
});

test("runReport defaults to page 1 and 25 rows, and an out-of-range page is empty", async () => {
  const first = await runReport("fleet", {}, { sources: sources() });
  assert.deepEqual(
    [first.page, first.limit, first.rows.length, first.total],
    [1, 25, 25, 30],
  );
  const beyond = await runReport(
    "fleet",
    { page: "9" },
    { sources: sources() },
  );
  assert.deepEqual([beyond.rows.length, beyond.total], [0, 30]);
});

test("invalid requests are rejected before any module is read", async () => {
  const src = sources();
  await assert.rejects(
    runReport("fleet", { status: "nope" }, { sources: src }),
    { code: "INVALID_REPORT_FILTER" },
  );
  await assert.rejects(runReport("fleet", { page: "0" }, { sources: src }), {
    code: "INVALID_PAGINATION",
  });
  await assert.rejects(runReport("bookings", {}, { sources: src }), {
    code: "UNKNOWN_REPORT",
    status: 404,
  });
  await assert.rejects(
    exportReport("fleet", { limit: "5" }, { sources: src }),
    { code: "INVALID_REPORT_FILTER" },
  );
  assert.equal(src.listBuses.calls.length, 0);
});

test("the CSV export holds every matching row and matches the JSON report", async () => {
  const json = await runReport(
    "fleet",
    { status: "inactive" },
    { sources: sources() },
  );
  const exported = await exportReport(
    "fleet",
    { status: "inactive" },
    { sources: sources() },
  );
  assert.equal(exported.rowCount, json.total);
  assert.equal(exported.rowCount, 10);
  assert.match(exported.filename, /^fleet-report-\d{4}-\d{2}-\d{2}\.csv$/);
  assert.equal(exported.csv.charCodeAt(0), 0xfeff);
  const lines = dataLines(exported.csv);
  assert.equal(lines.length, 10);
  assert.equal(
    exported.csv.slice(1).split("\r\n")[0],
    json.columns.map((c) => c.label).join(","),
  );
  assert.ok(lines.every((line) => line.includes(",Inactive,") === false)); // raw status keys, not labels
  assert.ok(lines.every((line) => line.includes(",inactive,")));
});

test("the CSV export is not limited to one page", async () => {
  const exported = await exportReport("fleet", {}, { sources: sources() });
  assert.equal(exported.rowCount, 30);
  assert.equal(dataLines(exported.csv).length, 30);
});

test("exported values that look like spreadsheet formulas are neutralised", async () => {
  const listBuses = listBusesFrom([bus(1, { busNumber: "=HYPERLINK(1)" })]);
  const exported = await exportReport("fleet", {}, { sources: { listBuses } });
  assert.match(dataLines(exported.csv)[0], /,'=HYPERLINK\(1\),/);
});

test("business dates follow the configured time zone, and bad values give null", () => {
  const instant = new Date("2026-12-15T20:00:00Z");
  assert.equal(businessDateOf(instant, "Asia/Karachi"), "2026-12-16");
  assert.equal(businessDateOf(instant, "UTC"), "2026-12-15");
  assert.equal(
    businessDateOf("2026-12-15T20:00:00Z", "Asia/Karachi"),
    "2026-12-16",
  );
  for (const bad of [null, undefined, "not a date"])
    assert.equal(businessDateOf(bad, "UTC"), null);
});

test("reporting is read-only: no database access and no write statements in its code", () => {
  for (const file of [
    "reports.js",
    "service.js",
    "routes.js",
    "csv.js",
    "collect.js",
  ]) {
    const code = fs
      .readFileSync(new URL(`./${file}`, import.meta.url), "utf8")
      .replace(/\/\/.*$/gm, "");
    assert.doesNotMatch(
      code,
      /database\/db\.js|database\/transaction\.js|from "pg"/,
      file,
    );
    assert.doesNotMatch(
      code,
      /\b(INSERT|UPDATE|DELETE|TRUNCATE|DROP|ALTER)\b/,
      file,
    );
    assert.doesNotMatch(code, /router\.(post|put|patch|delete)\(/, file);
  }
});
