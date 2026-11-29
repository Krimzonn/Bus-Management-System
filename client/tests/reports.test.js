import test from "node:test";
import assert from "node:assert/strict";
import { setCsrfToken } from "../src/services/api.js";
import { getReport } from "../src/features/reports/reportsApi.js";
import {
  REPORTS,
  REPORT_ORDER,
  availableReports,
  buildSummary,
  canExportReports,
  defaultFilters,
  formatCell,
  isDefaultFilters,
  validateFilters,
} from "../src/features/reports/reportModel.js";

test("exactly the seven reports exist and none is about passenger booking", () => {
  assert.deepEqual([...REPORT_ORDER].sort(), [
    "conflicts",
    "drivers",
    "fleet",
    "fuel",
    "maintenance",
    "recruitment",
    "schedules",
  ]);
  assert.doesNotMatch(JSON.stringify(REPORTS), /booking|passenger/i);
});

test("report access follows the permission baseline", () => {
  const keys = (role) => availableReports({ role }).map((r) => r.key);
  assert.equal(keys("admin").length, 7);
  assert.equal(keys("transportation_manager").length, 7);
  assert.equal(keys("administrative_staff").length, 6);
  assert.equal(keys("administrative_staff").includes("recruitment"), false);
  for (const role of ["driver", "applicant", "passenger", undefined]) {
    assert.deepEqual(keys(role), [], String(role));
    assert.equal(canExportReports({ role }), false, String(role));
  }
  assert.equal(canExportReports({ role: "administrative_staff" }), true);
});

test("defaults match the backend defaults and send only non-empty values", () => {
  assert.deepEqual(
    validateFilters(REPORTS.fleet, defaultFilters(REPORTS.fleet)).query,
    {
      archived: "false",
    },
  );
  assert.deepEqual(
    validateFilters(REPORTS.conflicts, defaultFilters(REPORTS.conflicts)).query,
    { result: "issues" },
  );
  assert.deepEqual(
    validateFilters(REPORTS.schedules, defaultFilters(REPORTS.schedules)).query,
    {},
  );
  assert.equal(
    isDefaultFilters(REPORTS.fleet, defaultFilters(REPORTS.fleet)),
    true,
  );
  assert.equal(
    isDefaultFilters(REPORTS.fleet, {
      ...defaultFilters(REPORTS.fleet),
      status: "inactive",
    }),
    false,
  );
});

test("date ranges and categories are validated and normalised", () => {
  const base = defaultFilters(REPORTS.drivers);
  const reversed = validateFilters(REPORTS.drivers, {
    ...base,
    dateFrom: "2026-05-02",
    dateTo: "2026-05-01",
  });
  assert.ok(reversed.errors.dateTo);
  const same = validateFilters(REPORTS.drivers, {
    ...base,
    dateFrom: "2026-05-01",
    dateTo: "2026-05-01",
  });
  assert.deepEqual(same.errors, {});
  assert.ok(
    validateFilters(REPORTS.drivers, { ...base, dateFrom: "2026-02-30" }).errors
      .dateFrom,
  );
  const category = validateFilters(REPORTS.drivers, {
    ...base,
    licenseCategory: " htv  a ",
  });
  assert.equal(category.query.licenseCategory, "HTV A");
  assert.ok(
    validateFilters(REPORTS.drivers, { ...base, licenseCategory: "%" }).errors
      .licenseCategory,
  );
});

test("cells: nulls, booleans, badges, dates, issues", () => {
  assert.deepEqual(formatCell("x", null), { text: "—" });
  assert.deepEqual(formatCell("archived", true), { text: "Yes" });
  assert.deepEqual(formatCell("status", "under_maintenance"), {
    text: "Under maintenance",
    tone: "amber",
  });
  assert.equal(formatCell("result", "ISSUES").tone, "red");
  assert.equal(formatCell("dueStatus", "none").text, "Not due");
  assert.equal(
    formatCell("issues", "BUS_CONFLICT; ROUTE_BLOCKED").text,
    "Bus conflict, Route blocked",
  );
  assert.equal(formatCell("issues", "").text, "—");
  assert.equal(formatCell("conflictingScheduleIds", "3; 5").text, "#3, #5");
  assert.equal(formatCell("issueCount", 0).text, "0");
});

test("fuel summary shows Insufficient data when the backend says so", () => {
  const { cards } = buildSummary("fuel", {
    recordCount: 1,
    totalLiters: "40.00",
    totalCost: "60.00",
    efficiency: { status: "insufficient_data", reason: "NOT_ENOUGH_RECORDS" },
  });
  assert.equal(cards[3].value, "Insufficient data");
  assert.equal(cards[3].unit, "");
});

test("conflict summary lists issues found", () => {
  const { cards, breakdown } = buildSummary("conflicts", {
    evaluated: 10,
    withIssues: 7,
    withoutIssues: 3,
    byIssue: { BUS_CONFLICT: 4, LICENSE_EXPIRED: 1 },
  });
  assert.equal(cards[1].value, "7");
  assert.deepEqual(
    breakdown.map((b) => b.label),
    ["Bus conflict", "License expired on trip date"],
  );
});

test("report requests use the shared session API with the exact route", async (t) => {
  const calls = [];
  setCsrfToken("test-token");
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, ...options });
    return {
      ok: true,
      json: async () => ({ success: true, data: { rows: [] } }),
    };
  });
  await getReport("fleet", {
    archived: "false",
    status: "",
    page: "1",
    limit: "25",
  });
  assert.equal(calls[0].method, "GET");
  assert.equal(
    calls[0].url,
    "/api/v1/reports/fleet?archived=false&page=1&limit=25",
  );
  assert.equal(calls[0].credentials, "include");
  setCsrfToken(null);
});
