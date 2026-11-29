import test from "node:test";
import assert from "node:assert/strict";
import { REPORT_TYPES, parseReportQuery } from "./validation.js";

const invalid = { code: "INVALID_REPORT_FILTER", status: 400 };
const parse = (type, query, options) => parseReportQuery(type, query, options);

test("seven report types, and an unknown one is a 404", () => {
  assert.equal(REPORT_TYPES.length, 7);
  for (const type of ["booking", "bookings", "", "constructor", "__proto__"]) {
    assert.throws(
      () => parse(type, {}),
      { code: "UNKNOWN_REPORT", status: 404 },
      type,
    );
  }
});

test("defaults: active-only for archivable reports, issues-only for conflicts", () => {
  for (const type of ["fleet", "drivers", "fuel", "maintenance"]) {
    assert.deepEqual(parse(type, {}).filters, { archived: "false" }, type);
  }
  assert.deepEqual(parse("conflicts", {}).filters, { result: "issues" });
  assert.deepEqual(parse("schedules", {}).filters, {});
  assert.deepEqual(parse("recruitment", {}).filters, {});
  assert.deepEqual(parse("fleet", {}), {
    filters: { archived: "false" },
    page: null,
    limit: null,
  });
  assert.deepEqual(parse("fleet", {}, { paginated: true }).page, 1);
  assert.deepEqual(parse("fleet", {}, { paginated: true }).limit, 25);
});

test("valid filters are accepted and normalised", () => {
  assert.deepEqual(
    parse("fleet", {
      status: "inactive",
      busId: "5",
      requiredLicenseCategory: " htv  a ",
      archived: "all",
    }).filters,
    {
      status: "inactive",
      busId: "5",
      requiredLicenseCategory: "HTV A",
      archived: "all",
    },
  );
  assert.deepEqual(
    parse("drivers", {
      driverId: "3",
      status: "absent",
      licenseStatus: "expired",
      licenseCategory: "ltv",
      dateFrom: "2026-01-01",
      dateTo: "2026-12-31",
    }).filters,
    {
      archived: "false",
      driverId: "3",
      status: "absent",
      licenseStatus: "expired",
      licenseCategory: "LTV",
      dateFrom: "2026-01-01",
      dateTo: "2026-12-31",
    },
  );
  assert.equal(
    parse("schedules", { status: "cancelled", routeId: "2" }).filters.routeId,
    "2",
  );
  assert.equal(parse("maintenance", { status: "none" }).filters.status, "none");
  assert.equal(
    parse("recruitment", { status: "test_interview" }).filters.status,
    "test_interview",
  );
  assert.equal(
    parse("conflicts", { status: "in_progress", result: "all" }).filters.result,
    "all",
  );
});

test("empty values are ignored", () => {
  assert.deepEqual(parse("fleet", { status: "", busId: "  " }).filters, {
    archived: "false",
  });
});

test("a filter that the report does not offer is rejected, never ignored", () => {
  assert.throws(() => parse("fleet", { dateFrom: "2026-01-01" }), invalid);
  assert.throws(() => parse("fleet", { q: "x" }), invalid);
  assert.throws(() => parse("schedules", { archived: "all" }), invalid);
  assert.throws(() => parse("recruitment", { busId: "1" }), invalid);
  assert.throws(() => parse("conflicts", { status: "completed" }), invalid);
  assert.throws(() => parse("fuel", { archived: "true" }), invalid);
  assert.equal(parse("fuel", { archived: "all" }).filters.archived, "all");
});

test("bad values are rejected", () => {
  for (const [type, query] of [
    ["fleet", { status: "Active" }],
    ["fleet", { archived: "yes" }],
    ["fleet", { busId: "0" }],
    ["fleet", { busId: "01" }],
    ["fleet", { busId: "abc" }],
    ["fleet", { busId: "1".repeat(19) }],
    ["fleet", { requiredLicenseCategory: "%" }],
    ["drivers", { licenseStatus: "soon" }],
    ["schedules", { dateFrom: "2026-02-30" }],
    ["schedules", { dateFrom: "2026-2-3" }],
    ["schedules", { dateTo: "1899-12-31" }],
    ["schedules", { dateTo: "9999-12-31" }],
    ["conflicts", { result: "some" }],
    ["fleet", { status: ["active"] }],
  ])
    assert.throws(
      () => parse(type, query),
      invalid,
      JSON.stringify([type, query]),
    );
  for (const bad of [null, [], "x"])
    assert.throws(() => parse("fleet", bad), invalid);
});

test("date ranges: equal bounds are fine, reversed bounds are not", () => {
  const same = parse("schedules", {
    dateFrom: "2026-05-01",
    dateTo: "2026-05-01",
  }).filters;
  assert.deepEqual([same.dateFrom, same.dateTo], ["2026-05-01", "2026-05-01"]);
  assert.equal(
    parse("schedules", { dateFrom: "1900-01-01", dateTo: "9999-12-30" }).filters
      .dateTo,
    "9999-12-30",
  );
  assert.throws(
    () => parse("schedules", { dateFrom: "2026-05-02", dateTo: "2026-05-01" }),
    { code: "INVALID_DATE_RANGE", status: 400 },
  );
});

test("pagination exists only for the JSON endpoint", () => {
  assert.throws(() => parse("fleet", { page: "1" }), invalid);
  assert.throws(() => parse("fleet", { limit: "10" }), invalid);
  const paged = parse(
    "fleet",
    { page: "3", limit: "100" },
    { paginated: true },
  );
  assert.deepEqual([paged.page, paged.limit], [3, 100]);
  assert.equal(
    parse("fleet", { page: "10000" }, { paginated: true }).page,
    10000,
  );
  for (const query of [
    { page: "0" },
    { page: "10001" },
    { page: "1.5" },
    { page: "-1" },
    { limit: "0" },
    { limit: "101" },
    { limit: "x" },
  ]) {
    assert.throws(
      () => parse("fleet", query, { paginated: true }),
      { code: "INVALID_PAGINATION", status: 400 },
      JSON.stringify(query),
    );
  }
});
