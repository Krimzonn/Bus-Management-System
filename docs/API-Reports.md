# API — Slice 13: Operational reports and CSV export

Backend only. All routes are under `/api/v1/reports` and are read-only (`GET` only).
Responses use the existing convention: `{ "success": true, "data": ... }` or
`{ "success": false, "code": "ERROR_CODE", "data": null }`. CSV exports return the file itself on
success and the JSON error shape on failure. Every route requires a signed-in session.

## Permissions

| Capability                                          | Roles                                               |
| --------------------------------------------------- | --------------------------------------------------- |
| `view-reports`                                      | admin, administrative_staff, transportation_manager |
| `export-reports`                                    | admin, administrative_staff, transportation_manager |
| `view-recruitment` (extra, recruitment report only) | admin, transportation_manager                       |

The JSON route needs `view-reports`. The CSV route needs `export-reports` and `view-reports`.
The recruitment report contains applicant personal data, so it additionally needs
`view-recruitment`; Administrative Staff therefore cannot read or export it. Migration
`017_reports.sql` (already part of the project) registers the first two capabilities.

## Routes

| Method and path             | Success                                                                                            |
| --------------------------- | -------------------------------------------------------------------------------------------------- |
| `GET /reports/:type`        | 200, `{ type, title, asOf, filters, columns, summary, rows, page, limit, total }`                  |
| `GET /reports/:type/export` | 200, `text/csv; charset=utf-8`, UTF-8 BOM, CRLF, `attachment; filename="<type>-report-<date>.csv"` |

`:type` is one of `fleet`, `drivers`, `schedules`, `fuel`, `maintenance`, `recruitment`, `conflicts`.
Any other value, including anything about passenger booking, returns `404 UNKNOWN_REPORT`.

JSON: `page` (default 1, max 10000) and `limit` (default 25, max 100) page the `rows`. `total` and
`summary` always describe the whole filtered set. CSV: always every matching row; `page` and
`limit` are rejected. A report larger than 10,000 rows returns `422 REPORT_TOO_LARGE`; narrow the
filters. All dates are `YYYY-MM-DD` between 1900-01-01 and 9999-12-30 and **both bounds are
inclusive**. A filter that a report does not offer is rejected with `400 INVALID_REPORT_FILTER`.

## Filters per report

| Report        | Filters (query string)                                                                                                                                   | Date range applies to                |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| `fleet`       | `busId`, `status` (active, inactive, under_maintenance), `requiredLicenseCategory`, `archived` (false, true, all; default false)                         | —                                    |
| `drivers`     | `driverId`, `status` (available, on_leave, absent), `licenseStatus` (valid, expiring_soon, expired), `licenseCategory`, `archived`, `dateFrom`, `dateTo` | license expiry date                  |
| `schedules`   | `dateFrom`, `dateTo`, `status` (scheduled, in_progress, completed, cancelled), `busId`, `driverId`, `routeId`                                            | travel date                          |
| `fuel`        | `dateFrom`, `dateTo`, `busId`, `archived` (false or all; default false)                                                                                  | purchase date                        |
| `maintenance` | `dateFrom`, `dateTo`, `busId`, `status` (overdue, upcoming, none; the due status), `archived`                                                            | service date                         |
| `recruitment` | `dateFrom`, `dateTo`, `status` (submitted, under_review, test_interview, selected, rejected)                                                             | submission date (business time zone) |
| `conflicts`   | `dateFrom`, `dateTo`, `busId`, `driverId`, `routeId`, `status` (scheduled, in_progress), `result` (issues or all; default issues)                        | travel date                          |

## Definitions

- **Fuel** totals and the efficiency estimate come from Fuel's own summary (inclusive range,
  archived excluded unless `archived=all`). With no dates the whole supported range is used.
  Efficiency is `{ status: "ok", ... }` or `{ status: "insufficient_data", label: "Insufficient data", reason }`.
  Amounts are exact decimal strings. No currency is shown because the application defines none.
- **Maintenance** `dueStatus` is Fleet's classification (overdue: next service before today; upcoming:
  today through today + 30; archived records are never due). The total cost is summed exactly.
- **Conflicts** looks at scheduled and in-progress trips only (cancelled and completed trips are
  history). For each reported trip it lists: `BUS_CONFLICT` / `DRIVER_CONFLICT` when another active
  trip of the same bus/driver overlaps its half-open interval `[departure, arrival)` (back-to-back
  trips never conflict; an earlier arrival time means the next day), and, for `scheduled` trips
  only, the current eligibility result of the existing rules: bus (`BUS_INACTIVE`,
  `BUS_UNDER_MAINTENANCE`, `BUS_ARCHIVED`, `BUS_NOT_FOUND`), route (`ROUTE_BLOCKED`, `ROUTE_ARCHIVED`,
  ...) and driver (`DRIVER_ON_LEAVE`, `DRIVER_ABSENT`, `DRIVER_ARCHIVED`, `LICENSE_EXPIRED` on the
  travel date, `LICENSE_CATEGORY_MISMATCH` with the bus's required category). In-progress trips are
  not re-checked for eligibility (D-05). The bus, driver, route and date filters only choose which
  trips are reported; overlaps are still found against all active trips within one day of the range.
  `conflictingScheduleIds` lists the overlapping trips.

## Errors

| Status | Codes                                                               |
| ------ | ------------------------------------------------------------------- |
| 400    | `INVALID_REPORT_FILTER`, `INVALID_DATE_RANGE`, `INVALID_PAGINATION` |
| 401    | `AUTHENTICATION_REQUIRED`, `ACCOUNT_INACTIVE`                       |
| 403    | `INSUFFICIENT_PERMISSION`                                           |
| 404    | `UNKNOWN_REPORT`                                                    |
| 422    | `REPORT_TOO_LARGE`                                                  |

## Notes

- Data is read only through the public read interfaces of Fleet, Drivers, Routes, Scheduling,
  Recruitment and Fuel. Reporting has no tables, no write endpoints and no database import.
- CSV cells that a spreadsheet could run as a formula are prefixed with `'`.
- Exports are not audited: which actions are audit-critical is still open (D-11).
- Not included: frontend, Urdu column labels (D-15), PDF or print output (D-16).
