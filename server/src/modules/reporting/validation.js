import { isCalendarDate } from "../../utils/business-date.js";

export const REPORT_TYPES = Object.freeze([
  "fleet",
  "drivers",
  "schedules",
  "fuel",
  "maintenance",
  "recruitment",
  "conflicts",
]);

export const MIN_REPORT_DATE = "1900-01-01";
// Matches the Fuel and Scheduling date ceilings.
export const MAX_REPORT_DATE = "9999-12-30";

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;
const MAX_PAGE = 10000;
const CATEGORY_PATTERN = /^[A-Z0-9][A-Z0-9 -]{0,19}$/;

const BUS_STATUSES = ["active", "inactive", "under_maintenance"];
const DRIVER_STATUSES = ["available", "on_leave", "absent"];
const LICENSE_STATES = ["valid", "expiring_soon", "expired"];
const SCHEDULE_STATUSES = [
  "scheduled",
  "in_progress",
  "completed",
  "cancelled",
];
const ACTIVE_SCHEDULE_STATUSES = ["scheduled", "in_progress"];
const DUE_STATUSES = ["overdue", "upcoming", "none"];
const APPLICATION_STATUSES = [
  "submitted",
  "under_review",
  "test_interview",
  "selected",
  "rejected",
];

export function reportError(code, status) {
  return Object.assign(new Error(code), { code, status });
}

const invalid = () => reportError("INVALID_REPORT_FILTER", 400);

const choice = (values) => (value) => {
  if (!values.includes(value)) throw invalid();
  return value;
};
const id = (value) => {
  if (!/^[1-9]\d{0,17}$/.test(value)) throw invalid();
  return value;
};
const date = (value) => {
  if (
    !isCalendarDate(value) ||
    value < MIN_REPORT_DATE ||
    value > MAX_REPORT_DATE
  ) {
    throw invalid();
  }
  return value;
};
const category = (value) => {
  const normalized = value.trim().replace(/\s+/g, " ").toUpperCase();
  if (!CATEGORY_PATTERN.test(normalized)) throw invalid();
  return normalized;
};
const archivedAny = choice(["false", "true", "all"]);
const archivedActiveOrAll = choice(["false", "all"]);

// Which filters each report accepts. Anything else is rejected, never ignored.
const SPECS = Object.freeze({
  fleet: {
    busId: id,
    status: choice(BUS_STATUSES),
    requiredLicenseCategory: category,
    archived: archivedAny,
  },
  drivers: {
    driverId: id,
    status: choice(DRIVER_STATUSES),
    licenseStatus: choice(LICENSE_STATES),
    licenseCategory: category,
    archived: archivedAny,
    dateFrom: date,
    dateTo: date,
  },
  schedules: {
    dateFrom: date,
    dateTo: date,
    status: choice(SCHEDULE_STATUSES),
    busId: id,
    driverId: id,
    routeId: id,
  },
  fuel: {
    dateFrom: date,
    dateTo: date,
    busId: id,
    archived: archivedActiveOrAll,
  },
  maintenance: {
    dateFrom: date,
    dateTo: date,
    busId: id,
    status: choice(DUE_STATUSES),
    archived: archivedAny,
  },
  recruitment: {
    dateFrom: date,
    dateTo: date,
    status: choice(APPLICATION_STATUSES),
  },
  conflicts: {
    dateFrom: date,
    dateTo: date,
    busId: id,
    driverId: id,
    routeId: id,
    status: choice(ACTIVE_SCHEDULE_STATUSES),
    result: choice(["issues", "all"]),
  },
});

const DEFAULTS = Object.freeze({
  fleet: { archived: "false" },
  drivers: { archived: "false" },
  fuel: { archived: "false" },
  maintenance: { archived: "false" },
  conflicts: { result: "issues" },
});

function positiveInteger(value, fallback, max) {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(value)) throw reportError("INVALID_PAGINATION", 400);
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1 || n > max) {
    throw reportError("INVALID_PAGINATION", 400);
  }
  return n;
}

// Validates the query string of one report. `paginated` is true for the JSON
// endpoint; the CSV export always contains every matching row, so it rejects
// page and limit instead of silently ignoring them.
export function parseReportQuery(type, query = {}, { paginated = false } = {}) {
  if (!REPORT_TYPES.includes(type)) throw reportError("UNKNOWN_REPORT", 404);
  if (!query || typeof query !== "object" || Array.isArray(query))
    throw invalid();

  const spec = SPECS[type];
  const values = {};
  for (const [key, raw] of Object.entries(query)) {
    const allowed =
      Object.hasOwn(spec, key) ||
      (paginated && (key === "page" || key === "limit"));
    if (!allowed || typeof raw !== "string") throw invalid();
    const text = raw.trim();
    if (text !== "") values[key] = text;
  }

  const filters = { ...(DEFAULTS[type] ?? {}) };
  for (const key of Object.keys(spec)) {
    if (values[key] !== undefined) filters[key] = spec[key](values[key]);
  }
  if (filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo) {
    throw reportError("INVALID_DATE_RANGE", 400);
  }

  return {
    filters,
    page: paginated ? positiveInteger(values.page, 1, MAX_PAGE) : null,
    limit: paginated
      ? positiveInteger(values.limit, DEFAULT_LIMIT, MAX_LIMIT)
      : null,
  };
}
