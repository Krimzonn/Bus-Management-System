import test from "node:test";
import assert from "node:assert/strict";
import { evaluateDriverEligibility } from "../drivers/index.js";
import { evaluateBusEligibility } from "../fleet/index.js";
import { evaluateRouteEligibility } from "../routes/index.js";
import { REPORT_DEFINITIONS } from "./reports.js";
import { MAX_REPORT_DATE, MIN_REPORT_DATE } from "./validation.js";

// Unit tests with fake module read interfaces. Reports must obtain every row
// through those interfaces, so each fake behaves like the real list function:
// it filters, pages ({ page, limit } as strings) and returns { items, total }.
const build = (type, filters, sources) =>
  REPORT_DEFINITIONS[type].build(filters, sources);
const ids = (rows, key) => rows.map((row) => row[key]);

function source(items, { match = () => true } = {}) {
  const calls = [];
  const fn = async (query) => {
    calls.push(query);
    const all = items.filter((item) => match(item, query));
    const page = Number(query.page ?? 1);
    const limit = Number(query.limit ?? 25);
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

function hasAllColumns(type, rows) {
  assert.ok(rows.length > 0, `${type} has rows to check`);
  for (const { key } of REPORT_DEFINITIONS[type].columns) {
    assert.ok(key in rows[0], `${type} row has column ${key}`);
  }
}

const archivedMatch = (item, q, flag) =>
  q.archived === undefined ||
  q.archived === "all" ||
  (q.archived === "true") === item[flag];

/* ----------------------------------------------------------------- scope */

test("exactly the seven agreed reports exist and none is about passenger booking", () => {
  assert.deepEqual(Object.keys(REPORT_DEFINITIONS).sort(), [
    "conflicts",
    "drivers",
    "fleet",
    "fuel",
    "maintenance",
    "recruitment",
    "schedules",
  ]);
  for (const definition of Object.values(REPORT_DEFINITIONS)) {
    assert.doesNotMatch(
      JSON.stringify(definition.columns),
      /booking|passenger|seat reservation/i,
    );
    assert.ok(definition.columns.length > 0);
    assert.equal(typeof definition.build, "function");
  }
});

/* ----------------------------------------------------------------- fleet */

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
const fleetMatch = (b, q) =>
  archivedMatch(b, q, "isArchived") &&
  (!q.status || b.status === q.status) &&
  (!q.requiredLicenseCategory ||
    b.requiredLicenseCategory === q.requiredLicenseCategory);
const BUSES = [
  bus(1),
  bus(2, { status: "inactive", seatingCapacity: 30 }),
  bus(3, { isArchived: true, seatingCapacity: 20 }),
  bus(4, {
    status: "under_maintenance",
    requiredLicenseCategory: "LTV",
    seatingCapacity: 50,
  }),
];

test("fleet: archived buses are hidden by default and included with archived=all", async () => {
  const listBuses = source(BUSES, { match: fleetMatch });
  const visible = await build("fleet", { archived: "false" }, { listBuses });
  assert.deepEqual(ids(visible.rows, "busId"), ["1", "2", "4"]);
  assert.deepEqual(visible.summary, {
    total: 3,
    totalSeats: 120,
    archived: 0,
    byStatus: { active: 1, inactive: 1, under_maintenance: 1 },
  });
  hasAllColumns("fleet", visible.rows);
  assert.equal(visible.rows[0].createdAt, "2026-01-01T00:00:00.000Z");
  assert.equal(visible.rows[0].archived, false);
  assert.equal(visible.rows[0].defaultRouteId, null);

  const all = await build("fleet", { archived: "all" }, { listBuses });
  assert.deepEqual(ids(all.rows, "busId"), ["1", "2", "3", "4"]);
  assert.deepEqual(
    [all.summary.total, all.summary.totalSeats, all.summary.archived],
    [4, 140, 1],
  );

  const onlyArchived = await build(
    "fleet",
    { archived: "true" },
    { listBuses },
  );
  assert.deepEqual(ids(onlyArchived.rows, "busId"), ["3"]);
});

test("fleet: status and category are pushed to Fleet; the bus filter is applied to the result", async () => {
  const listBuses = source(BUSES, { match: fleetMatch });
  const inactive = await build(
    "fleet",
    { archived: "false", status: "inactive" },
    { listBuses },
  );
  assert.deepEqual(ids(inactive.rows, "busId"), ["2"]);
  assert.equal(listBuses.calls[0].status, "inactive");
  assert.equal(listBuses.calls[0].archived, "false");
  assert.equal("requiredLicenseCategory" in listBuses.calls[0], false);

  const ltv = await build(
    "fleet",
    { archived: "all", requiredLicenseCategory: "LTV" },
    { listBuses },
  );
  assert.deepEqual(ids(ltv.rows, "busId"), ["4"]);

  const one = await build(
    "fleet",
    { archived: "false", busId: "1" },
    { listBuses },
  );
  assert.deepEqual(ids(one.rows, "busId"), ["1"]);
  assert.equal(one.summary.total, 1);
  assert.equal("busId" in listBuses.calls.at(-1), false);

  const none = await build(
    "fleet",
    { archived: "false", busId: "999" },
    { listBuses },
  );
  assert.deepEqual(none.rows, []);
  assert.equal(none.summary.total, 0);
});

test("fleet: every page is collected, 100 rows at a time", async () => {
  const many = Array.from({ length: 250 }, (_, i) => bus(i + 1));
  const listBuses = source(many, { match: fleetMatch });
  const result = await build("fleet", { archived: "false" }, { listBuses });
  assert.equal(result.rows.length, 250);
  assert.equal(new Set(ids(result.rows, "busId")).size, 250);
  assert.deepEqual(
    listBuses.calls.map((c) => [c.page, c.limit]),
    [
      ["1", "100"],
      ["2", "100"],
      ["3", "100"],
    ],
  );
  assert.equal(result.summary.total, 250);
  assert.equal(result.summary.totalSeats, 250 * 40);
});

test("report row limit: 10,000 rows are allowed, one more is refused", async () => {
  const exact = Array.from({ length: 10000 }, (_, i) => bus(i + 1));
  const ok = await build(
    "fleet",
    { archived: "false" },
    { listBuses: source(exact, { match: fleetMatch }) },
  );
  assert.equal(ok.rows.length, 10000);

  const listBuses = async () => ({
    items: [bus(1)],
    page: 1,
    limit: 100,
    total: 10001,
  });
  await assert.rejects(build("fleet", { archived: "false" }, { listBuses }), {
    code: "REPORT_TOO_LARGE",
    status: 422,
  });
});

/* --------------------------------------------------------------- drivers */

const driver = (id, o = {}) => ({
  id: String(id),
  fullName: `Driver ${id}`,
  licenseNumber: `L-${id}`,
  licenseCategory: "HTV",
  licenseExpiryDate: "2026-12-15",
  licenseStatus: "valid",
  status: "available",
  isArchived: false,
  ...o,
});
const driverMatch = (d, q) =>
  archivedMatch(d, q, "isArchived") &&
  (!q.status || d.status === q.status) &&
  (!q.licenseStatus || d.licenseStatus === q.licenseStatus) &&
  (!q.licenseCategory || d.licenseCategory === q.licenseCategory);
const DRIVERS = [
  driver(1, { licenseExpiryDate: "2026-12-01", licenseStatus: "expired" }),
  driver(2, {
    licenseExpiryDate: "2026-12-15",
    licenseStatus: "expiring_soon",
  }),
  driver(3, {
    licenseExpiryDate: "2026-12-31",
    licenseStatus: "expiring_soon",
  }),
  driver(4, {
    licenseExpiryDate: "2027-01-01",
    licenseStatus: "valid",
    status: "on_leave",
    licenseCategory: "LTV",
  }),
  driver(5, {
    licenseExpiryDate: "2026-12-31",
    licenseStatus: "expiring_soon",
    isArchived: true,
  }),
];

test("drivers: the license-expiry date range is inclusive at both ends", async () => {
  const listDrivers = source(DRIVERS, { match: driverMatch });
  const run = async (extra) =>
    ids(
      (await build("drivers", { archived: "false", ...extra }, { listDrivers }))
        .rows,
      "driverId",
    );
  assert.deepEqual(await run({}), ["1", "2", "3", "4"]);
  assert.deepEqual(
    await run({ dateFrom: "2026-12-15", dateTo: "2026-12-31" }),
    ["2", "3"],
  );
  assert.deepEqual(
    await run({ dateFrom: "2026-12-15", dateTo: "2026-12-15" }),
    ["2"],
  );
  assert.deepEqual(await run({ dateFrom: "2026-12-31" }), ["3", "4"]);
  assert.deepEqual(await run({ dateTo: "2026-12-01" }), ["1"]);
  assert.deepEqual(
    await run({ dateFrom: "2026-12-16", dateTo: "2026-12-30" }),
    [],
  );
});

test("drivers: status, license state and category go to Drivers; the driver filter is applied afterwards", async () => {
  const listDrivers = source(DRIVERS, { match: driverMatch });
  const onLeave = await build(
    "drivers",
    { archived: "false", status: "on_leave" },
    { listDrivers },
  );
  assert.deepEqual(ids(onLeave.rows, "driverId"), ["4"]);
  assert.equal(listDrivers.calls[0].status, "on_leave");
  const expired = await build(
    "drivers",
    { archived: "false", licenseStatus: "expired" },
    { listDrivers },
  );
  assert.deepEqual(ids(expired.rows, "driverId"), ["1"]);
  const ltv = await build(
    "drivers",
    { archived: "false", licenseCategory: "LTV" },
    { listDrivers },
  );
  assert.deepEqual(ids(ltv.rows, "driverId"), ["4"]);
  const one = await build(
    "drivers",
    { archived: "false", driverId: "3" },
    { listDrivers },
  );
  assert.deepEqual(ids(one.rows, "driverId"), ["3"]);
  assert.equal("driverId" in listDrivers.calls.at(-1), false);
});

test("drivers: archive policy, row shape and summaries", async () => {
  const listDrivers = source(DRIVERS, { match: driverMatch });
  const active = await build("drivers", { archived: "false" }, { listDrivers });
  assert.equal(
    active.rows.some((r) => r.archived),
    false,
  );
  assert.deepEqual(active.summary, {
    total: 4,
    byStatus: { available: 3, on_leave: 1, absent: 0 },
    byLicenseStatus: { valid: 1, expiring_soon: 2, expired: 1 },
  });
  hasAllColumns("drivers", active.rows);
  const all = await build("drivers", { archived: "all" }, { listDrivers });
  assert.equal(all.rows.length, 5);
  assert.equal(all.rows.find((r) => r.driverId === "5").archived, true);
});

/* ------------------------------------------------------------- schedules */

const sched = (o) => {
  const s = {
    id: "1",
    travelDate: "2026-12-10",
    departureTime: "08:00",
    arrivalTime: "12:00",
    status: "scheduled",
    busId: "1",
    driverId: "1",
    routeId: "1",
    ...o,
  };
  return {
    arrivalDate: s.travelDate,
    ...s,
    bus: { id: s.busId, busNumber: `B-${s.busId}` },
    driver: { id: s.driverId, fullName: `Driver ${s.driverId}` },
    route: {
      id: s.routeId,
      routeCode: `R-${s.routeId}`,
      origin: "A",
      destination: "B",
    },
  };
};
const scheduleMatch = (s, q) =>
  (!q.dateFrom || s.travelDate >= q.dateFrom) &&
  (!q.dateTo || s.travelDate <= q.dateTo) &&
  (!q.status || s.status === q.status) &&
  (!q.busId || s.busId === q.busId) &&
  (!q.driverId || s.driverId === q.driverId) &&
  (!q.routeId || s.routeId === q.routeId);
const SCHEDULES = [
  sched({ id: "1", travelDate: "2026-12-09" }),
  sched({
    id: "2",
    travelDate: "2026-12-10",
    status: "completed",
    driverId: "2",
    routeId: "2",
  }),
  sched({
    id: "3",
    travelDate: "2026-12-11",
    status: "in_progress",
    busId: "2",
    departureTime: "22:00",
    arrivalTime: "02:00",
    arrivalDate: "2026-12-12",
  }),
  sched({
    id: "4",
    travelDate: "2026-12-12",
    status: "cancelled",
    busId: "2",
    driverId: "2",
    routeId: "2",
  }),
];

test("schedules: the date range is inclusive and every filter is pushed to Scheduling", async () => {
  const listSchedules = source(SCHEDULES, { match: scheduleMatch });
  const run = async (filters) =>
    ids(
      (await build("schedules", filters, { listSchedules })).rows,
      "scheduleId",
    );
  assert.deepEqual(await run({}), ["1", "2", "3", "4"]);
  assert.deepEqual(
    await run({ dateFrom: "2026-12-10", dateTo: "2026-12-11" }),
    ["2", "3"],
  );
  assert.deepEqual(
    await run({ dateFrom: "2026-12-10", dateTo: "2026-12-10" }),
    ["2"],
  );
  assert.deepEqual(await run({ dateFrom: "2026-12-12" }), ["4"]);
  assert.deepEqual(await run({ dateTo: "2026-12-09" }), ["1"]);
  assert.deepEqual(await run({ status: "completed" }), ["2"]);
  assert.deepEqual(await run({ busId: "1" }), ["1", "2"]);
  assert.deepEqual(await run({ driverId: "1" }), ["1", "3"]);
  assert.deepEqual(await run({ routeId: "2" }), ["2", "4"]);
  assert.deepEqual(await run({ busId: "2", status: "cancelled" }), ["4"]);
  const last = listSchedules.calls.at(-1);
  assert.deepEqual([last.busId, last.status], ["2", "cancelled"]);
  assert.equal("driverId" in last, false);
});

test("schedules: rows carry names, overnight arrival date and summary counts", async () => {
  const listSchedules = source(SCHEDULES, { match: scheduleMatch });
  const result = await build("schedules", {}, { listSchedules });
  hasAllColumns("schedules", result.rows);
  const night = result.rows.find((r) => r.scheduleId === "3");
  assert.deepEqual(
    [
      night.travelDate,
      night.departureTime,
      night.arrivalDate,
      night.arrivalTime,
    ],
    ["2026-12-11", "22:00", "2026-12-12", "02:00"],
  );
  assert.deepEqual(
    [
      night.busNumber,
      night.driverName,
      night.routeCode,
      night.origin,
      night.destination,
    ],
    ["B-2", "Driver 1", "R-1", "A", "B"],
  );
  assert.deepEqual(result.summary, {
    total: 4,
    byStatus: { scheduled: 1, in_progress: 1, completed: 1, cancelled: 1 },
  });
});

/* ------------------------------------------------------------------ fuel */

const fuelRecord = (id, o = {}) => ({
  id: String(id),
  busId: "1",
  busNumber: "B-1",
  purchaseDate: "2026-11-01",
  liters: "40.00",
  totalCost: "60.00",
  odometer: 1000,
  isArchived: false,
  ...o,
});
const FUEL = [
  fuelRecord(1),
  fuelRecord(2, { purchaseDate: "2026-11-02", odometer: 1400 }),
  fuelRecord(3, { busId: "2", busNumber: "B-2", purchaseDate: "2026-11-03" }),
  fuelRecord(4, { purchaseDate: "2026-11-02", isArchived: true }),
];
const fuelMatch = (r, q) =>
  archivedMatch(r, q, "isArchived") &&
  (!q.busId || r.busId === q.busId) &&
  (!q.purchaseFrom || r.purchaseDate >= q.purchaseFrom) &&
  (!q.purchaseTo || r.purchaseDate <= q.purchaseTo);
const SUMMARY = {
  recordCount: 2,
  totalLiters: "80.00",
  totalCost: "110.50",
  efficiency: { status: "ok", distancePerLiter: 7.5 },
};

test("fuel: totals come from Fuel's own summary; with no dates the whole supported range is used", async () => {
  const summaryCalls = [];
  const getFuelSummary = async (q) => {
    summaryCalls.push(q);
    return SUMMARY;
  };
  const listFuelRecords = source(FUEL, { match: fuelMatch });
  const result = await build(
    "fuel",
    { archived: "false" },
    { getFuelSummary, listFuelRecords },
  );
  assert.deepEqual(summaryCalls[0], {
    startDate: MIN_REPORT_DATE,
    endDate: MAX_REPORT_DATE,
    archived: "false",
  });
  assert.equal("purchaseFrom" in listFuelRecords.calls[0], false);
  assert.deepEqual(ids(result.rows, "recordId"), ["1", "2", "3"]);
  assert.deepEqual(result.summary, SUMMARY);
  hasAllColumns("fuel", result.rows);
  assert.deepEqual(
    [
      result.rows[0].liters,
      result.rows[0].totalCost,
      result.rows[0].odometer,
      result.rows[0].archived,
    ],
    ["40.00", "60.00", 1000, false],
  );
});

test("fuel: dates are inclusive and the same range, bus and archive policy reach summary and list", async () => {
  const summaryCalls = [];
  const getFuelSummary = async (q) => {
    summaryCalls.push(q);
    return SUMMARY;
  };
  const listFuelRecords = source(FUEL, { match: fuelMatch });
  const filters = {
    dateFrom: "2026-11-02",
    dateTo: "2026-11-02",
    busId: "1",
    archived: "all",
  };
  const result = await build("fuel", filters, {
    getFuelSummary,
    listFuelRecords,
  });
  assert.deepEqual(summaryCalls[0], {
    startDate: "2026-11-02",
    endDate: "2026-11-02",
    archived: "all",
    busId: "1",
  });
  assert.deepEqual(
    [
      listFuelRecords.calls[0].purchaseFrom,
      listFuelRecords.calls[0].purchaseTo,
      listFuelRecords.calls[0].busId,
    ],
    ["2026-11-02", "2026-11-02", "1"],
  );
  assert.deepEqual(ids(result.rows, "recordId"), ["2", "4"]);
  assert.equal(result.rows.find((r) => r.recordId === "4").archived, true);

  const span = await build(
    "fuel",
    { dateFrom: "2026-11-01", dateTo: "2026-11-03", archived: "false" },
    { getFuelSummary, listFuelRecords },
  );
  assert.deepEqual(ids(span.rows, "recordId"), ["1", "2", "3"]);
});

/* ----------------------------------------------------------- maintenance */

const maint = (id, o = {}) => ({
  id: String(id),
  busId: "1",
  busNumber: "B-1",
  serviceDate: "2026-11-01",
  maintenanceType: "Oil change",
  workDescription: "Changed oil",
  cost: "150.00",
  odometer: null,
  nextServiceDate: null,
  dueStatus: "none",
  isArchived: false,
  ...o,
});
const maintMatch = (r, q) =>
  archivedMatch(r, q, "isArchived") &&
  (!q.busId || r.busId === q.busId) &&
  (!q.serviceFrom || r.serviceDate >= q.serviceFrom) &&
  (!q.serviceTo || r.serviceDate <= q.serviceTo);
const MAINT = [
  maint(1, { nextServiceDate: "2026-12-01", dueStatus: "overdue" }),
  maint(2, {
    serviceDate: "2026-11-10",
    cost: "20.50",
    odometer: 5000,
    nextServiceDate: "2026-12-20",
    dueStatus: "upcoming",
  }),
  maint(3, { serviceDate: "2026-11-20", cost: "0.00" }),
  maint(4, { serviceDate: "2026-11-05", cost: "10.00", isArchived: true }),
];

test("maintenance: totals are exact, the due-status filter is applied to the result, dates are inclusive", async () => {
  const listMaintenance = source(MAINT, { match: maintMatch });
  const all = await build(
    "maintenance",
    { archived: "false" },
    { listMaintenance },
  );
  assert.deepEqual(ids(all.rows, "recordId"), ["1", "2", "3"]);
  assert.deepEqual(all.summary, {
    total: 3,
    totalCost: "170.50",
    byDueStatus: { overdue: 1, upcoming: 1, none: 1 },
  });
  hasAllColumns("maintenance", all.rows);
  assert.equal(all.rows[0].odometer, null);
  assert.equal(all.rows[1].odometer, 5000);

  const overdue = await build(
    "maintenance",
    { archived: "false", status: "overdue" },
    { listMaintenance },
  );
  assert.deepEqual(ids(overdue.rows, "recordId"), ["1"]);
  assert.equal(overdue.summary.total, 1);
  assert.equal(overdue.summary.totalCost, "150.00");
  assert.equal("status" in listMaintenance.calls.at(-1), false);

  const range = await build(
    "maintenance",
    { archived: "false", dateFrom: "2026-11-10", dateTo: "2026-11-20" },
    { listMaintenance },
  );
  assert.deepEqual(ids(range.rows, "recordId"), ["2", "3"]);
  assert.deepEqual(
    [
      listMaintenance.calls.at(-1).serviceFrom,
      listMaintenance.calls.at(-1).serviceTo,
    ],
    ["2026-11-10", "2026-11-20"],
  );

  const withArchived = await build(
    "maintenance",
    { archived: "all" },
    { listMaintenance },
  );
  assert.deepEqual(ids(withArchived.rows, "recordId"), ["1", "2", "3", "4"]);
  const bus = await build(
    "maintenance",
    { archived: "all", busId: "1" },
    { listMaintenance },
  );
  assert.equal(bus.rows.length, 4);
});

/* ----------------------------------------------------------- recruitment */

const application = (id, status, created, o = {}) => ({
  id: String(id),
  full_name: `Applicant ${id}`,
  applicant_email: `a${id}@example.com`,
  status,
  created_at: new Date(created),
  interview_date: null,
  interview_outcome: null,
  decision_reason: null,
  driver_id: null,
  ...o,
});
const APPLICATIONS = [
  application(1, "submitted", "2026-11-01T10:00:00Z"),
  application(2, "under_review", "2026-11-02T10:00:00Z"),
  application(3, "selected", "2026-11-03T10:00:00Z", {
    interview_date: "2026-11-02",
    interview_outcome: "passed",
    decision_reason: "Qualified",
    driver_id: "9",
  }),
  application(4, "rejected", "2026-11-04T10:00:00Z"),
];
const dateOf = (value) => value.toISOString().slice(0, 10);

function applicationsSource(items) {
  const calls = [];
  const fn = async (owner, query) => {
    calls.push({ owner, query });
    const all = items.filter((a) => !query.status || a.status === query.status);
    const page = Number(query.page),
      limit = Number(query.limit);
    return {
      items: all.slice((page - 1) * limit, page * limit),
      page,
      limit,
      hasMore: all.length > page * limit,
    };
  };
  fn.calls = calls;
  return fn;
}

test("recruitment: reads all applications (not one applicant's), dates are inclusive", async () => {
  const listApplications = applicationsSource(APPLICATIONS);
  const run = async (filters) =>
    ids(
      (await build("recruitment", filters, { listApplications, dateOf })).rows,
      "applicationId",
    );
  assert.deepEqual(await run({}), ["1", "2", "3", "4"]);
  assert.equal(listApplications.calls[0].owner, null);
  assert.deepEqual(
    await run({ dateFrom: "2026-11-02", dateTo: "2026-11-03" }),
    ["2", "3"],
  );
  assert.deepEqual(
    await run({ dateFrom: "2026-11-04", dateTo: "2026-11-04" }),
    ["4"],
  );
  assert.deepEqual(await run({ dateTo: "2026-11-01" }), ["1"]);
  assert.deepEqual(await run({ status: "selected" }), ["3"]);
  assert.equal(listApplications.calls.at(-1).query.status, "selected");
});

test("recruitment: rows, summary and multi-page collection through hasMore", async () => {
  const listApplications = applicationsSource(APPLICATIONS);
  const result = await build("recruitment", {}, { listApplications, dateOf });
  hasAllColumns("recruitment", result.rows);
  const selected = result.rows.find((r) => r.applicationId === "3");
  assert.deepEqual(
    [
      selected.applicantEmail,
      selected.submittedDate,
      selected.interviewOutcome,
      selected.decisionReason,
      selected.driverId,
    ],
    ["a3@example.com", "2026-11-03", "passed", "Qualified", "9"],
  );
  assert.equal(result.rows[0].interviewDate, null);
  assert.deepEqual(result.summary, {
    total: 4,
    byStatus: {
      submitted: 1,
      under_review: 1,
      test_interview: 0,
      selected: 1,
      rejected: 1,
    },
  });

  const many = Array.from({ length: 250 }, (_, i) =>
    application(i + 1, "submitted", "2026-11-01T10:00:00Z"),
  );
  const paged = applicationsSource(many);
  const all = await build(
    "recruitment",
    {},
    { listApplications: paged, dateOf },
  );
  assert.equal(all.rows.length, 250);
  assert.deepEqual(
    paged.calls.map((c) => c.query.page),
    ["1", "2", "3"],
  );
});

/* ------------------------------------------------------------- conflicts */

const CONFLICT_SCHEDULES = [
  sched({
    id: "1",
    busId: "1",
    driverId: "1",
    departureTime: "10:00",
    arrivalTime: "14:00",
  }),
  sched({
    id: "2",
    busId: "1",
    driverId: "2",
    departureTime: "13:00",
    arrivalTime: "15:00",
  }),
  sched({
    id: "3",
    busId: "2",
    driverId: "3",
    departureTime: "08:00",
    arrivalTime: "10:00",
  }),
  sched({
    id: "4",
    busId: "2",
    driverId: "3",
    departureTime: "10:00",
    arrivalTime: "12:00",
  }),
  sched({
    id: "5",
    busId: "3",
    driverId: "5",
    departureTime: "22:00",
    arrivalTime: "02:00",
    arrivalDate: "2026-12-11",
  }),
  sched({
    id: "6",
    busId: "4",
    driverId: "5",
    travelDate: "2026-12-11",
    departureTime: "01:00",
    arrivalTime: "03:00",
  }),
  sched({
    id: "7",
    busId: "5",
    driverId: "6",
    routeId: "2",
    departureTime: "09:00",
    arrivalTime: "11:00",
  }),
  sched({
    id: "8",
    status: "cancelled",
    busId: "1",
    driverId: "1",
    departureTime: "10:00",
    arrivalTime: "14:00",
  }),
  sched({
    id: "9",
    status: "in_progress",
    busId: "6",
    driverId: "7",
    travelDate: "2026-12-12",
    departureTime: "10:00",
    arrivalTime: "12:00",
  }),
  sched({
    id: "10",
    busId: "6",
    driverId: "8",
    travelDate: "2026-12-12",
    departureTime: "11:00",
    arrivalTime: "13:00",
  }),
  sched({
    id: "11",
    status: "in_progress",
    busId: "7",
    driverId: "9",
    travelDate: "2026-12-13",
    departureTime: "10:00",
    arrivalTime: "12:00",
  }),
];

function conflictSources() {
  const buses = Array.from({ length: 7 }, (_, i) =>
    bus(i + 1, { status: [5, 7].includes(i + 1) ? "inactive" : "active" }),
  );
  const routes = [
    { id: "1", status: "unblocked", isArchived: false },
    { id: "2", status: "blocked", isArchived: false },
  ];
  const drivers = Array.from({ length: 12 }, (_, i) =>
    driver(i + 1, { licenseExpiryDate: "2030-01-01" }),
  );
  return {
    listSchedules: source(CONFLICT_SCHEDULES, { match: scheduleMatch }),
    listBuses: source(buses, { match: fleetMatch }),
    listRoutes: source(routes),
    listDrivers: source(drivers, { match: driverMatch }),
    // The real rules of Fleet, Routes and Drivers, through their public interfaces.
    evaluateBusEligibility,
    evaluateRouteEligibility,
    evaluateDriverEligibility,
  };
}

test("conflicts: bus and driver overlaps and eligibility issues are found, back-to-back trips are not", async () => {
  const sources = conflictSources();
  const result = await build("conflicts", { result: "issues" }, sources);
  assert.deepEqual(ids(result.rows, "scheduleId"), [
    "7",
    "1",
    "2",
    "5",
    "6",
    "9",
    "10",
  ]);
  const row = (id) => result.rows.find((r) => r.scheduleId === id);
  assert.deepEqual(
    [row("1").issues, row("1").conflictingScheduleIds],
    ["BUS_CONFLICT", "2"],
  );
  assert.deepEqual(
    [row("2").issues, row("2").conflictingScheduleIds],
    ["BUS_CONFLICT", "1"],
  );
  // overnight trip against a trip that starts after midnight, with the same driver
  assert.deepEqual(
    [row("5").issues, row("5").conflictingScheduleIds],
    ["DRIVER_CONFLICT", "6"],
  );
  assert.deepEqual(
    [row("6").issues, row("6").conflictingScheduleIds],
    ["DRIVER_CONFLICT", "5"],
  );
  assert.equal(row("7").issues, "BUS_INACTIVE; ROUTE_BLOCKED");
  assert.equal(row("7").issueCount, 2);
  assert.equal(row("10").issues, "BUS_CONFLICT");
  assert.equal(row("9").eligibilityChecked, false);
  assert.equal(row("1").result, "ISSUES");
  hasAllColumns("conflicts", result.rows);
  assert.deepEqual(result.summary, {
    evaluated: 10,
    withIssues: 7,
    withoutIssues: 3,
    byIssue: {
      BUS_CONFLICT: 4,
      DRIVER_CONFLICT: 2,
      BUS_INACTIVE: 1,
      ROUTE_BLOCKED: 1,
    },
  });
});

test("conflicts: result=all lists clean trips; back-to-back and cancelled trips are not conflicts", async () => {
  const result = await build("conflicts", { result: "all" }, conflictSources());
  assert.deepEqual(ids(result.rows, "scheduleId"), [
    "3",
    "7",
    "1",
    "4",
    "2",
    "5",
    "6",
    "9",
    "10",
    "11",
  ]);
  const row = (id) => result.rows.find((r) => r.scheduleId === id);
  for (const id of ["3", "4"]) {
    assert.deepEqual(
      [row(id).result, row(id).issues, row(id).eligibilityChecked],
      ["OK", "", true],
    );
  }
  // 8 is cancelled and identical in time to 1: never listed, never a conflict partner
  assert.equal(
    result.rows.some((r) => r.scheduleId === "8"),
    false,
  );
  assert.equal(row("1").conflictingScheduleIds, "2");
  // an in-progress trip is not checked for current eligibility (D-05)
  assert.deepEqual(
    [row("11").result, row("11").eligibilityChecked],
    ["OK", false],
  );
});

test("conflicts: filters choose what is reported, not what is compared", async () => {
  const sources = conflictSources();
  const run = async (filters) =>
    ids(
      (await build("conflicts", { result: "issues", ...filters }, sources))
        .rows,
      "scheduleId",
    );
  assert.deepEqual(await run({ busId: "1" }), ["1", "2"]);
  assert.deepEqual(await run({ driverId: "5" }), ["5", "6"]);
  assert.deepEqual(await run({ routeId: "2" }), ["7"]);
  assert.deepEqual(await run({ status: "in_progress" }), ["9"]);

  // Only 11 December is reported, yet its conflict with the overnight trip that
  // started on 10 December is still found: the fetched window is one day wider.
  const windowed = conflictSources();
  const result = await build(
    "conflicts",
    { result: "issues", dateFrom: "2026-12-11", dateTo: "2026-12-11" },
    windowed,
  );
  assert.deepEqual(ids(result.rows, "scheduleId"), ["6"]);
  assert.deepEqual(
    [result.rows[0].issues, result.rows[0].conflictingScheduleIds],
    ["DRIVER_CONFLICT", "5"],
  );
  for (const call of windowed.listSchedules.calls) {
    assert.deepEqual(
      [call.dateFrom, call.dateTo],
      ["2026-12-10", "2026-12-12"],
    );
  }
  assert.deepEqual(
    windowed.listSchedules.calls.map((c) => c.status),
    ["scheduled", "in_progress"],
  );
});

test("conflicts: lookups are skipped when no scheduled trip is reported", async () => {
  const sources = conflictSources();
  const result = await build(
    "conflicts",
    { result: "all", status: "in_progress" },
    sources,
  );
  assert.deepEqual(ids(result.rows, "scheduleId"), ["9", "11"]);
  assert.equal(sources.listBuses.calls.length, 0);
  assert.equal(sources.listRoutes.calls.length, 0);
  assert.equal(sources.listDrivers.calls.length, 0);
});

test("conflicts: the existing eligibility rules apply (archived, license expiry and category)", async () => {
  const sources = conflictSources();
  const buses = [
    bus(1, { isArchived: true }),
    bus(2, { requiredLicenseCategory: "LTV" }),
  ];
  sources.listBuses = source(buses, { match: fleetMatch });
  sources.listDrivers = source(
    [
      driver(1, { licenseExpiryDate: "2026-12-09" }), // expired before the trip
      driver(2, { licenseExpiryDate: "2026-12-10" }), // valid through the trip date
      driver(3),
    ],
    { match: driverMatch },
  );
  sources.listSchedules = source(
    [
      sched({ id: "1", busId: "1", driverId: "1" }),
      sched({
        id: "2",
        busId: "2",
        driverId: "2",
        departureTime: "13:00",
        arrivalTime: "14:00",
      }),
    ],
    { match: scheduleMatch },
  );
  const result = await build("conflicts", { result: "all" }, sources);
  const row = (id) => result.rows.find((r) => r.scheduleId === id);
  assert.equal(row("1").issues, "BUS_ARCHIVED; LICENSE_EXPIRED");
  assert.equal(row("2").issues, "LICENSE_CATEGORY_MISMATCH"); // HTV driver on an LTV bus
});
