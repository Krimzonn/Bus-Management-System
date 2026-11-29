// Reporting service (Slice 13). Read-only: every data source is a public read
// interface of another module (AGENTS.md section 5). This file touches no table.
import { businessToday } from "../../utils/business-date.js";
import { evaluateDriverEligibility, listDrivers } from "../drivers/index.js";
import {
  evaluateBusEligibility,
  listBuses,
  listMaintenance,
} from "../fleet/index.js";
import { getFuelSummary, listFuelRecords } from "../fuel/index.js";
import { listApplications } from "../recruitment/index.js";
import { evaluateRouteEligibility, listRoutes } from "../routes/index.js";
import { listSchedules } from "../scheduling/index.js";
import { toCsv } from "./csv.js";
import { REPORT_DEFINITIONS } from "./reports.js";
import { parseReportQuery } from "./validation.js";

// Calendar date (business time zone) of a stored timestamp, or null.
export function businessDateOf(value, timeZone) {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return businessToday(date, timeZone);
}

export const defaultSources = Object.freeze({
  listBuses,
  evaluateBusEligibility,
  listRoutes,
  evaluateRouteEligibility,
  listDrivers,
  evaluateDriverEligibility,
  listSchedules,
  getFuelSummary,
  listFuelRecords,
  listMaintenance,
  listApplications,
  dateOf: (value) => businessDateOf(value),
});

// JSON report: one page of rows, plus a summary over the whole filtered set.
export async function runReport(
  type,
  query = {},
  { sources = defaultSources } = {},
) {
  const { filters, page, limit } = parseReportQuery(type, query, {
    paginated: true,
  });
  const definition = REPORT_DEFINITIONS[type];
  const { rows, summary } = await definition.build(filters, sources);
  return {
    type,
    title: definition.title,
    asOf: businessToday(),
    filters,
    columns: definition.columns,
    summary,
    rows: rows.slice((page - 1) * limit, page * limit),
    page,
    limit,
    total: rows.length,
  };
}

// CSV export: every row that matches the filters (never a single page).
export async function exportReport(
  type,
  query = {},
  { sources = defaultSources } = {},
) {
  const { filters } = parseReportQuery(type, query);
  const definition = REPORT_DEFINITIONS[type];
  const { rows } = await definition.build(filters, sources);
  return {
    filename: `${type}-report-${businessToday()}.csv`,
    csv: toCsv(definition.columns, rows),
    rowCount: rows.length,
  };
}
