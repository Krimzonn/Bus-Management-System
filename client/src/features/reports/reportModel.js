// Report definitions, filter validation, summaries and cell formatting for the
// reports screens. Validation mirrors server/src/modules/reporting/validation.js
// for early feedback only: the backend remains the authority. Rows, columns,
// totals and summaries always come from the backend and are never recalculated here.

import { ApiError, errorMessage } from "../../services/api.js";
import { CAPABILITIES, can } from "../../utils/permissions.js";
import {
  MAX_DATE,
  MIN_DATE,
  dateInRange,
  describeEfficiency,
  formatCost,
  formatDate,
  formatDateTime,
  formatLiters,
  formatOdometer,
} from "../fuel/fuelModel.js";

export { MAX_DATE, MIN_DATE };
export const PAGE_SIZE = 25;

/* ---- Error text. Codes come from the backend; wording lives only here. ---- */

const REPORT_ERRORS = {
  UNKNOWN_REPORT: "This report does not exist.",
  INVALID_REPORT_FILTER:
    "One of the filters is not valid. Check the values and try again.",
  INVALID_DATE_RANGE: "The start date must be on or before the end date.",
  INVALID_PAGINATION:
    "That page is not available. Go back to the first page and try again.",
  REPORT_TOO_LARGE:
    "This report has more than 10,000 rows. Narrow the filters (for example, use a shorter date range) and try again.",
  INSUFFICIENT_PERMISSION: "You do not have access to this report.",
};

export function reportErrorMessage(error) {
  if (error instanceof ApiError && Object.hasOwn(REPORT_ERRORS, error.code)) {
    return REPORT_ERRORS[error.code];
  }
  return errorMessage(error);
}

/* ---- Filter field builders ---- */

const opt = (value, label) => ({ value, label });

const select = (key, label, options, extra = {}) => ({
  kind: "select",
  key,
  label,
  options,
  allowEmpty: true,
  allLabel: "All",
  default: "",
  ...extra,
});
const date = (key, label) => ({ kind: "date", key, label, default: "" });
const text = (key, label, placeholder) => ({
  kind: "text",
  key,
  label,
  placeholder,
  default: "",
});
const lookup = (key, label, source, allLabel) => ({
  kind: "lookup",
  key,
  label,
  source,
  allLabel,
  default: "",
});
const archive = (options) =>
  select("archived", "Show", options, { allowEmpty: false, default: "false" });

const ARCHIVE_ALL = [
  opt("false", "Active only"),
  opt("true", "Archived only"),
  opt("all", "Active and archived"),
];
const ARCHIVE_ACTIVE_OR_ALL = [
  opt("false", "Active only"),
  opt("all", "Active and archived"),
];
const BUS_STATUSES = [
  opt("active", "Active"),
  opt("inactive", "Inactive"),
  opt("under_maintenance", "Under maintenance"),
];
const DRIVER_STATUSES = [
  opt("available", "Available"),
  opt("on_leave", "On leave"),
  opt("absent", "Absent"),
];
const LICENSE_STATES = [
  opt("valid", "Valid"),
  opt("expiring_soon", "Expiring soon"),
  opt("expired", "Expired"),
];
const SCHEDULE_STATUSES = [
  opt("scheduled", "Scheduled"),
  opt("in_progress", "In progress"),
  opt("completed", "Completed"),
  opt("cancelled", "Cancelled"),
];
const DUE_STATUSES = [
  opt("overdue", "Overdue"),
  opt("upcoming", "Upcoming"),
  opt("none", "Not due"),
];
const APPLICATION_STATUSES = [
  opt("submitted", "Application Submitted"),
  opt("under_review", "Under Review"),
  opt("test_interview", "Test/Interview"),
  opt("selected", "Selected"),
  opt("rejected", "Rejected"),
];

/* ---- The seven reports (filters match the backend exactly) ---- */

export const REPORTS = Object.freeze({
  fleet: {
    key: "fleet",
    label: "Fleet",
    title: "Fleet report",
    description: "Buses, seating, status and required license category.",
    idKey: "busId",
    needsRecruitment: false,
    fields: [
      lookup("busId", "Bus", "buses", "All buses"),
      select("status", "Bus status", BUS_STATUSES, {
        allLabel: "All statuses",
      }),
      text("requiredLicenseCategory", "License category", "e.g. HTV"),
      archive(ARCHIVE_ALL),
    ],
  },
  drivers: {
    key: "drivers",
    label: "Drivers and licenses",
    title: "Driver and license report",
    description:
      "Driver status and license validity. The date range applies to the license expiry date.",
    idKey: "driverId",
    needsRecruitment: false,
    fields: [
      lookup("driverId", "Driver", "drivers", "All drivers"),
      select("status", "Driver status", DRIVER_STATUSES, {
        allLabel: "All statuses",
      }),
      select("licenseStatus", "License status", LICENSE_STATES, {
        allLabel: "All license states",
      }),
      text("licenseCategory", "License category", "e.g. HTV"),
      date("dateFrom", "License expires from"),
      date("dateTo", "License expires to"),
      archive(ARCHIVE_ALL),
    ],
  },
  schedules: {
    key: "schedules",
    label: "Schedules",
    title: "Schedule report",
    description:
      "Trips with their bus, driver and route. The date range applies to the travel date.",
    idKey: "scheduleId",
    needsRecruitment: false,
    fields: [
      date("dateFrom", "Travel date from"),
      date("dateTo", "Travel date to"),
      select("status", "Trip status", SCHEDULE_STATUSES, {
        allLabel: "All statuses",
      }),
      lookup("busId", "Bus", "buses", "All buses"),
      lookup("driverId", "Driver", "drivers", "All drivers"),
      lookup("routeId", "Route", "routes", "All routes"),
    ],
  },
  fuel: {
    key: "fuel",
    label: "Fuel",
    title: "Fuel report",
    description:
      "Fuel purchases, totals and an efficiency estimate. The date range applies to the purchase date.",
    idKey: "recordId",
    needsRecruitment: false,
    fields: [
      date("dateFrom", "Purchase date from"),
      date("dateTo", "Purchase date to"),
      lookup("busId", "Bus", "buses", "All buses"),
      archive(ARCHIVE_ACTIVE_OR_ALL),
    ],
  },
  maintenance: {
    key: "maintenance",
    label: "Maintenance",
    title: "Maintenance report",
    description:
      "Service history and due status. The date range applies to the service date.",
    idKey: "recordId",
    needsRecruitment: false,
    fields: [
      date("dateFrom", "Service date from"),
      date("dateTo", "Service date to"),
      lookup("busId", "Bus", "buses", "All buses"),
      select("status", "Due status", DUE_STATUSES, {
        allLabel: "All due statuses",
      }),
      archive(ARCHIVE_ALL),
    ],
  },
  recruitment: {
    key: "recruitment",
    label: "Recruitment",
    title: "Recruitment report",
    description:
      "Applications and their outcomes. The date range applies to the submission date.",
    idKey: "applicationId",
    needsRecruitment: true,
    fields: [
      date("dateFrom", "Submitted from"),
      date("dateTo", "Submitted to"),
      select("status", "Application status", APPLICATION_STATUSES, {
        allLabel: "All statuses",
      }),
    ],
  },
  conflicts: {
    key: "conflicts",
    label: "Conflicts and eligibility",
    title: "Conflict and eligibility report",
    description:
      "Scheduled and in-progress trips with overlapping buses or drivers, or an assignment that is no longer eligible.",
    idKey: "scheduleId",
    needsRecruitment: false,
    fields: [
      date("dateFrom", "Travel date from"),
      date("dateTo", "Travel date to"),
      lookup("busId", "Bus", "buses", "All buses"),
      lookup("driverId", "Driver", "drivers", "All drivers"),
      lookup("routeId", "Route", "routes", "All routes"),
      select(
        "status",
        "Trip status",
        [opt("scheduled", "Scheduled"), opt("in_progress", "In progress")],
        { allLabel: "Scheduled and in progress" },
      ),
      select(
        "result",
        "Show",
        [
          opt("issues", "Only trips with issues"),
          opt("all", "All active trips"),
        ],
        { allowEmpty: false, default: "issues" },
      ),
    ],
  },
});

export const REPORT_ORDER = Object.freeze([
  "fleet",
  "drivers",
  "schedules",
  "fuel",
  "maintenance",
  "recruitment",
  "conflicts",
]);

/* ---- Permissions (UI hints only; the backend checks every request) ---- */

// The recruitment report holds applicant personal data, so it also needs
// view-recruitment (Admin and Transportation Manager).
export function availableReports(user) {
  if (!can(user, CAPABILITIES.VIEW_REPORTS)) return [];
  return REPORT_ORDER.map((key) => REPORTS[key]).filter(
    (report) =>
      !report.needsRecruitment || can(user, CAPABILITIES.VIEW_RECRUITMENT),
  );
}

export const canExportReports = (user) =>
  can(user, CAPABILITIES.EXPORT_REPORTS);

/* ---- Filters ---- */

const CATEGORY_PATTERN = /^[A-Z0-9][A-Z0-9 -]{0,19}$/;

export function defaultFilters(definition) {
  return Object.fromEntries(
    definition.fields.map((field) => [field.key, field.default]),
  );
}

export function isDefaultFilters(definition, values) {
  return definition.fields.every(
    (field) => (values[field.key] ?? "") === field.default,
  );
}

// Returns field errors and the query to send (only non-empty values, normalised).
export function validateFilters(definition, values) {
  const errors = {};
  const query = {};
  for (const field of definition.fields) {
    let value =
      typeof values[field.key] === "string" ? values[field.key].trim() : "";
    if (field.kind === "text") value = value.replace(/\s+/g, " ").toUpperCase();
    if (value === "") continue;
    if (field.kind === "date" && !dateInRange(value)) {
      errors[field.key] = "Enter a real date (year 1900 or later).";
      continue;
    }
    if (field.kind === "text" && !CATEGORY_PATTERN.test(value)) {
      errors[field.key] =
        "Use up to 20 letters, digits, spaces or “-”, starting with a letter or digit.";
      continue;
    }
    query[field.key] = value;
  }
  if (query.dateFrom && query.dateTo && query.dateFrom > query.dateTo) {
    errors.dateTo = "The end date must be on or after the start date.";
  }
  return { errors, query };
}

export function lookupOptions(source, lookups) {
  const archived = (item) => (item.isArchived ? " (archived)" : "");
  if (source === "buses") {
    return lookups.buses.map((bus) => ({
      value: bus.id,
      label: `${bus.busNumber}${archived(bus)}`,
    }));
  }
  if (source === "drivers") {
    return lookups.drivers.map((driver) => ({
      value: driver.id,
      label: `${driver.fullName}${archived(driver)}`,
    }));
  }
  return lookups.routes.map((route) => ({
    value: route.id,
    label: `${route.routeCode} · ${route.origin} → ${route.destination}${archived(route)}`,
  }));
}

/* ---- Labels and tones ---- */

const VALUE_LABELS = {
  test_interview: "Test/Interview",
  under_review: "Under Review",
  submitted: "Application Submitted",
  none: "Not due",
  OK: "OK",
  ISSUES: "Issues",
};

function humanize(value) {
  const spaced = String(value).replace(/_/g, " ").toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export const valueLabel = (value) => VALUE_LABELS[value] ?? humanize(value);

const TONE = {
  active: "green",
  available: "green",
  valid: "green",
  selected: "green",
  completed: "green",
  passed: "green",
  OK: "green",
  inactive: "red",
  absent: "red",
  expired: "red",
  rejected: "red",
  failed: "red",
  overdue: "red",
  ISSUES: "red",
  under_maintenance: "amber",
  on_leave: "amber",
  expiring_soon: "amber",
  upcoming: "amber",
  under_review: "amber",
  test_interview: "amber",
  in_progress: "amber",
  scheduled: "navy",
  submitted: "navy",
  cancelled: "grey",
  none: "grey",
};

const ISSUE_LABELS = {
  BUS_CONFLICT: "Bus conflict",
  DRIVER_CONFLICT: "Driver conflict",
  BUS_INACTIVE: "Bus inactive",
  BUS_UNDER_MAINTENANCE: "Bus under maintenance",
  BUS_ARCHIVED: "Bus archived",
  BUS_NOT_FOUND: "Bus not found",
  ROUTE_BLOCKED: "Route blocked",
  ROUTE_ARCHIVED: "Route archived",
  ROUTE_UNAVAILABLE: "Route unavailable",
  ROUTE_NOT_FOUND: "Route not found",
  DRIVER_ON_LEAVE: "Driver on leave",
  DRIVER_ABSENT: "Driver absent",
  DRIVER_UNAVAILABLE: "Driver unavailable",
  DRIVER_ARCHIVED: "Driver archived",
  DRIVER_NOT_FOUND: "Driver not found",
  LICENSE_EXPIRED: "License expired on trip date",
  LICENSE_CATEGORY_MISMATCH: "License category mismatch",
};

export const issueLabel = (code) => ISSUE_LABELS[code] ?? humanize(code);

/* ---- Cells ---- */

const BADGE_KEYS = new Set([
  "status",
  "licenseStatus",
  "dueStatus",
  "result",
  "interviewOutcome",
]);
const DATE_KEYS = new Set([
  "travelDate",
  "arrivalDate",
  "licenseExpiryDate",
  "purchaseDate",
  "serviceDate",
  "nextServiceDate",
  "submittedDate",
  "interviewDate",
]);
const DATETIME_KEYS = new Set(["createdAt", "updatedAt"]);
export const NUMERIC_KEYS = new Set([
  "seatingCapacity",
  "liters",
  "totalCost",
  "cost",
  "odometer",
  "issueCount",
]);

// Returns { text, tone? }. A tone means "show as a badge".
export function formatCell(key, value) {
  if (value === null || value === undefined || value === "") {
    return { text: "—" };
  }
  if (typeof value === "boolean") return { text: value ? "Yes" : "No" };
  if (BADGE_KEYS.has(key)) {
    return { text: valueLabel(value), tone: TONE[value] ?? "grey" };
  }
  if (DATE_KEYS.has(key)) return { text: formatDate(value) };
  if (DATETIME_KEYS.has(key)) return { text: formatDateTime(value) };
  if (key === "liters") return { text: formatLiters(value) };
  if (key === "cost" || key === "totalCost") return { text: formatCost(value) };
  if (key === "odometer") return { text: formatOdometer(value) };
  if (key === "issues") {
    return {
      text: String(value).split("; ").map(issueLabel).join(", "),
    };
  }
  if (key === "conflictingScheduleIds") {
    return {
      text: String(value)
        .split("; ")
        .map((id) => `#${id}`)
        .join(", "),
    };
  }
  return { text: String(value) };
}

/* ---- Summaries (numbers come from the backend summary object) ---- */

const num = (value) => Number(value ?? 0).toLocaleString();
const card = (label, value, tone = "navy", note = "") => ({
  label,
  value,
  tone,
  note,
});

// Returns { cards: [{ label, value, unit?, tone, note }], breakdown: [{ label, value }] }.
export function buildSummary(type, summary) {
  const s = summary ?? {};
  switch (type) {
    case "fleet":
      return {
        cards: [
          card("Buses", num(s.total), "navy", "Matching the filters"),
          card("Total seats", num(s.totalSeats), "navy", "Across these buses"),
          card("Active", num(s.byStatus?.active), "green"),
          card("Inactive", num(s.byStatus?.inactive), "red"),
          card(
            "Under maintenance",
            num(s.byStatus?.under_maintenance),
            "amber",
          ),
          card("Archived", num(s.archived), "grey"),
        ],
        breakdown: [],
      };
    case "drivers":
      return {
        cards: [
          card("Drivers", num(s.total), "navy", "Matching the filters"),
          card("Available", num(s.byStatus?.available), "green"),
          card("On leave", num(s.byStatus?.on_leave), "amber"),
          card("Absent", num(s.byStatus?.absent), "red"),
          card("License valid", num(s.byLicenseStatus?.valid), "green"),
          card(
            "License expiring soon",
            num(s.byLicenseStatus?.expiring_soon),
            "amber",
            "Within 30 days",
          ),
          card("License expired", num(s.byLicenseStatus?.expired), "red"),
        ],
        breakdown: [],
      };
    case "schedules":
      return {
        cards: [
          card("Trips", num(s.total), "navy", "Matching the filters"),
          card("Scheduled", num(s.byStatus?.scheduled), "navy"),
          card("In progress", num(s.byStatus?.in_progress), "amber"),
          card("Completed", num(s.byStatus?.completed), "green"),
          card("Cancelled", num(s.byStatus?.cancelled), "grey"),
        ],
        breakdown: [],
      };
    case "fuel": {
      const efficiency = describeEfficiency(s.efficiency);
      return {
        cards: [
          card(
            "Fuel records",
            num(s.recordCount),
            "navy",
            "In the selected range",
          ),
          {
            label: "Total fuel",
            value: formatLiters(s.totalLiters),
            unit: "liters",
            tone: "amber",
            note: "Sum of liters purchased",
          },
          card(
            "Total expenditure",
            formatCost(s.totalCost),
            "green",
            "No currency is configured",
          ),
          {
            label: "Fuel efficiency (estimate)",
            value: efficiency.value,
            unit: efficiency.ok ? efficiency.unit : "",
            tone: efficiency.ok ? "navy" : "grey",
            note: efficiency.note,
          },
        ],
        breakdown: [],
      };
    }
    case "maintenance":
      return {
        cards: [
          card("Records", num(s.total), "navy", "Matching the filters"),
          card(
            "Total cost",
            formatCost(s.totalCost),
            "green",
            "No currency is configured",
          ),
          card("Overdue", num(s.byDueStatus?.overdue), "red"),
          card(
            "Upcoming",
            num(s.byDueStatus?.upcoming),
            "amber",
            "Within 30 days",
          ),
          card("Not due", num(s.byDueStatus?.none), "grey"),
        ],
        breakdown: [],
      };
    case "recruitment":
      return {
        cards: [
          card("Applications", num(s.total), "navy", "Matching the filters"),
          card("Submitted", num(s.byStatus?.submitted), "navy"),
          card("Under review", num(s.byStatus?.under_review), "amber"),
          card("Test/Interview", num(s.byStatus?.test_interview), "amber"),
          card("Selected", num(s.byStatus?.selected), "green"),
          card("Rejected", num(s.byStatus?.rejected), "red"),
        ],
        breakdown: [],
      };
    case "conflicts":
      return {
        cards: [
          card(
            "Trips checked",
            num(s.evaluated),
            "navy",
            "Scheduled and in progress",
          ),
          card("With issues", num(s.withIssues), "red"),
          card("Without issues", num(s.withoutIssues), "green"),
        ],
        breakdown: Object.entries(s.byIssue ?? {}).map(([code, count]) => ({
          label: issueLabel(code),
          value: num(count),
        })),
      };
    default:
      return { cards: [], breakdown: [] };
  }
}
