// The seven read-only reports. Every data source is injected (`d`) and is a public
// read interface of another module; this file never touches a table, so a report
// can never modify a domain record.
import { addDays } from "../../utils/business-date.js";
import { collectAll } from "./collect.js";
import { sumDecimals } from "./decimal.js";
import { MAX_REPORT_DATE, MIN_REPORT_DATE } from "./validation.js";

const cols = (...pairs) => pairs.map(([key, label]) => ({ key, label }));
const iso = (value) =>
  value instanceof Date ? value.toISOString() : (value ?? null);
const defined = (object) =>
  Object.fromEntries(
    Object.entries(object).filter(
      ([, value]) => value !== undefined && value !== null && value !== "",
    ),
  );
const inRange = (value, from, to) =>
  typeof value === "string" && (!from || value >= from) && (!to || value <= to);
const tally = (items, pick, keys) =>
  Object.fromEntries(
    keys.map((key) => [key, items.filter((item) => pick(item) === key).length]),
  );
const compareIds = (a, b) =>
  a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
const compareSchedules = (a, b) =>
  a.travelDate.localeCompare(b.travelDate) ||
  a.departureTime.localeCompare(b.departureTime) ||
  compareIds(a.id, b.id);

/* ---------------------------------------------------------------- fleet */

async function fleet(f, d) {
  const buses = await collectAll((paging) =>
    d.listBuses({
      ...defined({
        status: f.status,
        requiredLicenseCategory: f.requiredLicenseCategory,
      }),
      archived: f.archived,
      ...paging,
    }),
  );
  const selected = buses.filter((bus) => !f.busId || bus.id === f.busId);
  return {
    rows: selected.map((bus) => ({
      busId: bus.id,
      busNumber: bus.busNumber,
      seatingCapacity: bus.seatingCapacity,
      status: bus.status,
      requiredLicenseCategory: bus.requiredLicenseCategory,
      defaultRouteId: bus.defaultRouteId ?? null,
      defaultDriverId: bus.defaultDriverId ?? null,
      archived: bus.isArchived,
      createdAt: iso(bus.createdAt),
      updatedAt: iso(bus.updatedAt),
    })),
    summary: {
      total: selected.length,
      totalSeats: selected.reduce((sum, bus) => sum + bus.seatingCapacity, 0),
      archived: selected.filter((bus) => bus.isArchived).length,
      byStatus: tally(selected, (bus) => bus.status, [
        "active",
        "inactive",
        "under_maintenance",
      ]),
    },
  };
}

/* -------------------------------------------------------------- drivers */

async function drivers(f, d) {
  const all = await collectAll((paging) =>
    d.listDrivers({
      ...defined({
        status: f.status,
        licenseStatus: f.licenseStatus,
        licenseCategory: f.licenseCategory,
      }),
      archived: f.archived,
      ...paging,
    }),
  );
  const selected = all.filter(
    (driver) =>
      (!f.driverId || driver.id === f.driverId) &&
      ((!f.dateFrom && !f.dateTo) ||
        inRange(driver.licenseExpiryDate, f.dateFrom, f.dateTo)),
  );
  return {
    rows: selected.map((driver) => ({
      driverId: driver.id,
      fullName: driver.fullName,
      licenseNumber: driver.licenseNumber,
      licenseCategory: driver.licenseCategory,
      licenseExpiryDate: driver.licenseExpiryDate,
      licenseStatus: driver.licenseStatus,
      status: driver.status,
      archived: driver.isArchived,
    })),
    summary: {
      total: selected.length,
      byStatus: tally(selected, (driver) => driver.status, [
        "available",
        "on_leave",
        "absent",
      ]),
      byLicenseStatus: tally(selected, (driver) => driver.licenseStatus, [
        "valid",
        "expiring_soon",
        "expired",
      ]),
    },
  };
}

/* ------------------------------------------------------------ schedules */

const scheduleRow = (s) => ({
  scheduleId: s.id,
  travelDate: s.travelDate,
  departureTime: s.departureTime,
  arrivalDate: s.arrivalDate,
  arrivalTime: s.arrivalTime,
  status: s.status,
  busId: s.busId,
  busNumber: s.bus?.busNumber ?? null,
  driverId: s.driverId,
  driverName: s.driver?.fullName ?? null,
  routeId: s.routeId,
  routeCode: s.route?.routeCode ?? null,
  origin: s.route?.origin ?? null,
  destination: s.route?.destination ?? null,
});

async function schedules(f, d) {
  const items = await collectAll((paging) =>
    d.listSchedules({
      ...defined({
        dateFrom: f.dateFrom,
        dateTo: f.dateTo,
        status: f.status,
        busId: f.busId,
        driverId: f.driverId,
        routeId: f.routeId,
      }),
      ...paging,
    }),
  );
  return {
    rows: items.map(scheduleRow),
    summary: {
      total: items.length,
      byStatus: tally(items, (s) => s.status, [
        "scheduled",
        "in_progress",
        "completed",
        "cancelled",
      ]),
    },
  };
}

/* ----------------------------------------------------------------- fuel */

async function fuel(f, d) {
  // Totals and the efficiency estimate come from Fuel itself, so the report always
  // uses Fuel's own definitions. With no dates, the whole supported range is used.
  const summary = await d.getFuelSummary({
    startDate: f.dateFrom ?? MIN_REPORT_DATE,
    endDate: f.dateTo ?? MAX_REPORT_DATE,
    archived: f.archived,
    ...defined({ busId: f.busId }),
  });
  const records = await collectAll((paging) =>
    d.listFuelRecords({
      archived: f.archived,
      ...defined({
        busId: f.busId,
        purchaseFrom: f.dateFrom,
        purchaseTo: f.dateTo,
      }),
      ...paging,
    }),
  );
  return {
    rows: records.map((record) => ({
      recordId: record.id,
      busId: record.busId,
      busNumber: record.busNumber ?? null,
      purchaseDate: record.purchaseDate,
      liters: record.liters,
      totalCost: record.totalCost,
      odometer: record.odometer,
      archived: record.isArchived,
    })),
    summary: {
      recordCount: summary.recordCount,
      totalLiters: summary.totalLiters,
      totalCost: summary.totalCost,
      efficiency: summary.efficiency,
    },
  };
}

/* ---------------------------------------------------------- maintenance */

async function maintenance(f, d) {
  const records = await collectAll((paging) =>
    d.listMaintenance({
      archived: f.archived,
      ...defined({
        busId: f.busId,
        serviceFrom: f.dateFrom,
        serviceTo: f.dateTo,
      }),
      ...paging,
    }),
  );
  const selected = records.filter(
    (record) => !f.status || record.dueStatus === f.status,
  );
  return {
    rows: selected.map((record) => ({
      recordId: record.id,
      busId: record.busId,
      busNumber: record.busNumber,
      serviceDate: record.serviceDate,
      maintenanceType: record.maintenanceType,
      workDescription: record.workDescription,
      cost: record.cost,
      odometer: record.odometer ?? null,
      nextServiceDate: record.nextServiceDate ?? null,
      dueStatus: record.dueStatus,
      archived: record.isArchived,
    })),
    summary: {
      total: selected.length,
      totalCost: sumDecimals(selected.map((record) => record.cost)),
      byDueStatus: tally(selected, (record) => record.dueStatus, [
        "overdue",
        "upcoming",
        "none",
      ]),
    },
  };
}

/* ---------------------------------------------------------- recruitment */

async function recruitment(f, d) {
  const applications = await collectAll((paging) =>
    d.listApplications(null, { ...defined({ status: f.status }), ...paging }),
  );
  const dated = applications.map((application) => ({
    application,
    submittedDate: d.dateOf(application.created_at),
  }));
  const selected = dated.filter(({ submittedDate }) =>
    inRange(submittedDate, f.dateFrom, f.dateTo),
  );
  return {
    rows: selected.map(({ application, submittedDate }) => ({
      applicationId: application.id,
      fullName: application.full_name,
      applicantEmail: application.applicant_email,
      status: application.status,
      submittedDate,
      interviewDate: application.interview_date ?? null,
      interviewOutcome: application.interview_outcome ?? null,
      decisionReason: application.decision_reason ?? null,
      driverId: application.driver_id ?? null,
    })),
    summary: {
      total: selected.length,
      byStatus: tally(selected, ({ application }) => application.status, [
        "submitted",
        "under_review",
        "test_interview",
        "selected",
        "rejected",
      ]),
    },
  };
}

/* ------------------------------------------------------------ conflicts */

const toMinutes = (day, time) => {
  const [year, month, date] = day.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  return Date.UTC(year, month - 1, date, hour, minute) / 60000;
};

// Same half-open [departure, arrival) interval the database exclusion constraints
// use, so back-to-back trips never conflict and overnight trips run into the next day.
function findOverlaps(schedules, keyOf) {
  const groups = new Map();
  for (const schedule of schedules) {
    const key = keyOf(schedule);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({
      id: schedule.id,
      start: toMinutes(schedule.travelDate, schedule.departureTime),
      end: toMinutes(schedule.arrivalDate, schedule.arrivalTime),
    });
  }
  const overlaps = new Map();
  const link = (a, b) => {
    if (!overlaps.has(a)) overlaps.set(a, new Set());
    overlaps.get(a).add(b);
  };
  for (const group of groups.values()) {
    group.sort((a, b) => a.start - b.start || a.end - b.end);
    for (let i = 0; i < group.length; i += 1) {
      for (
        let j = i + 1;
        j < group.length && group[j].start < group[i].end;
        j += 1
      ) {
        link(group[i].id, group[j].id);
        link(group[j].id, group[i].id);
      }
    }
  }
  return overlaps;
}

const clampFrom = (day) => {
  const earlier = addDays(day, -1);
  return earlier < MIN_REPORT_DATE ? MIN_REPORT_DATE : earlier;
};
const clampTo = (day) => {
  const later = addDays(day, 1);
  return later > MAX_REPORT_DATE ? MAX_REPORT_DATE : later;
};

async function conflicts(f, d) {
  // Overlaps are looked for among ALL active trips near the requested dates (an
  // overnight trip can overlap one that starts the day before or after), while the
  // bus, driver and route filters only choose which trips are reported.
  const window = defined({
    dateFrom: f.dateFrom ? clampFrom(f.dateFrom) : undefined,
    dateTo: f.dateTo ? clampTo(f.dateTo) : undefined,
  });
  const active = [];
  const seen = new Set();
  for (const status of ["scheduled", "in_progress"]) {
    const items = await collectAll((paging) =>
      d.listSchedules({ ...window, status, ...paging }),
    );
    for (const item of items) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        active.push(item);
      }
    }
  }

  const selected = active
    .filter(
      (s) =>
        (!f.status || s.status === f.status) &&
        inRange(s.travelDate, f.dateFrom, f.dateTo) &&
        (!f.busId || s.busId === f.busId) &&
        (!f.driverId || s.driverId === f.driverId) &&
        (!f.routeId || s.routeId === f.routeId),
    )
    .sort(compareSchedules);

  const needsLookups = selected.some((s) => s.status === "scheduled");
  const [buses, routes, people] = needsLookups
    ? await Promise.all([
        collectAll((paging) => d.listBuses({ archived: "all", ...paging })),
        collectAll((paging) => d.listRoutes({ archived: "all", ...paging })),
        collectAll((paging) => d.listDrivers({ archived: "all", ...paging })),
      ])
    : [[], [], []];
  const busById = new Map(buses.map((bus) => [bus.id, bus]));
  const routeById = new Map(routes.map((route) => [route.id, route]));
  const driverById = new Map(people.map((driver) => [driver.id, driver]));

  const busOverlaps = findOverlaps(active, (s) => s.busId);
  const driverOverlaps = findOverlaps(active, (s) => s.driverId);

  const evaluated = selected.map((s) => {
    const issues = [];
    const eligibilityChecked = s.status === "scheduled";
    if (eligibilityChecked) {
      const bus = busById.get(s.busId) ?? null;
      const busResult = d.evaluateBusEligibility(bus);
      if (!busResult.eligible) issues.push(busResult.reason);
      const routeResult = d.evaluateRouteEligibility(
        routeById.get(s.routeId) ?? null,
      );
      if (!routeResult.eligible) issues.push(routeResult.reason);
      // The license category requirement comes from the bus record.
      if (bus) {
        const driverResult = d.evaluateDriverEligibility(
          driverById.get(s.driverId) ?? null,
          {
            tripDate: s.travelDate,
            requiredLicenseCategory: bus.requiredLicenseCategory,
          },
        );
        if (!driverResult.eligible) issues.push(driverResult.reason);
      }
    }
    const busPartners = busOverlaps.get(s.id) ?? new Set();
    const driverPartners = driverOverlaps.get(s.id) ?? new Set();
    if (busPartners.size) issues.push("BUS_CONFLICT");
    if (driverPartners.size) issues.push("DRIVER_CONFLICT");
    const partners = [...new Set([...busPartners, ...driverPartners])].sort(
      compareIds,
    );
    return {
      schedule: s,
      issues,
      row: {
        scheduleId: s.id,
        travelDate: s.travelDate,
        departureTime: s.departureTime,
        arrivalDate: s.arrivalDate,
        arrivalTime: s.arrivalTime,
        status: s.status,
        busNumber: s.bus?.busNumber ?? null,
        driverName: s.driver?.fullName ?? null,
        routeCode: s.route?.routeCode ?? null,
        eligibilityChecked,
        result: issues.length ? "ISSUES" : "OK",
        issueCount: issues.length,
        issues: issues.join("; "),
        conflictingScheduleIds: partners.join("; "),
      },
    };
  });

  const byIssue = {};
  for (const { issues } of evaluated) {
    for (const issue of issues) byIssue[issue] = (byIssue[issue] ?? 0) + 1;
  }
  const withIssues = evaluated.filter(({ issues }) => issues.length).length;
  const shown =
    f.result === "issues"
      ? evaluated.filter(({ issues }) => issues.length)
      : evaluated;
  return {
    rows: shown.map(({ row }) => row),
    summary: {
      evaluated: evaluated.length,
      withIssues,
      withoutIssues: evaluated.length - withIssues,
      byIssue,
    },
  };
}

/* ---------------------------------------------------------- definitions */

export const REPORT_DEFINITIONS = Object.freeze({
  fleet: {
    title: "Fleet report",
    build: fleet,
    columns: cols(
      ["busId", "Bus ID"],
      ["busNumber", "Bus number"],
      ["seatingCapacity", "Seating capacity"],
      ["status", "Status"],
      ["requiredLicenseCategory", "Required license category"],
      ["defaultRouteId", "Default route ID"],
      ["defaultDriverId", "Default driver ID"],
      ["archived", "Archived"],
      ["createdAt", "Created at"],
      ["updatedAt", "Updated at"],
    ),
  },
  drivers: {
    title: "Driver and license report",
    build: drivers,
    columns: cols(
      ["driverId", "Driver ID"],
      ["fullName", "Full name"],
      ["licenseNumber", "License number"],
      ["licenseCategory", "License category"],
      ["licenseExpiryDate", "License expiry date"],
      ["licenseStatus", "License status"],
      ["status", "Driver status"],
      ["archived", "Archived"],
    ),
  },
  schedules: {
    title: "Schedule report",
    build: schedules,
    columns: cols(
      ["scheduleId", "Schedule ID"],
      ["travelDate", "Travel date"],
      ["departureTime", "Departure time"],
      ["arrivalDate", "Arrival date"],
      ["arrivalTime", "Arrival time"],
      ["status", "Status"],
      ["busId", "Bus ID"],
      ["busNumber", "Bus number"],
      ["driverId", "Driver ID"],
      ["driverName", "Driver name"],
      ["routeId", "Route ID"],
      ["routeCode", "Route code"],
      ["origin", "Origin"],
      ["destination", "Destination"],
    ),
  },
  fuel: {
    title: "Fuel report",
    build: fuel,
    columns: cols(
      ["recordId", "Record ID"],
      ["busId", "Bus ID"],
      ["busNumber", "Bus number"],
      ["purchaseDate", "Purchase date"],
      ["liters", "Liters"],
      ["totalCost", "Total cost"],
      ["odometer", "Odometer"],
      ["archived", "Archived"],
    ),
  },
  maintenance: {
    title: "Maintenance report",
    build: maintenance,
    columns: cols(
      ["recordId", "Record ID"],
      ["busId", "Bus ID"],
      ["busNumber", "Bus number"],
      ["serviceDate", "Service date"],
      ["maintenanceType", "Maintenance type"],
      ["workDescription", "Work description"],
      ["cost", "Cost"],
      ["odometer", "Odometer"],
      ["nextServiceDate", "Next service date"],
      ["dueStatus", "Due status"],
      ["archived", "Archived"],
    ),
  },
  recruitment: {
    title: "Recruitment report",
    build: recruitment,
    columns: cols(
      ["applicationId", "Application ID"],
      ["fullName", "Full name"],
      ["applicantEmail", "Applicant email"],
      ["status", "Status"],
      ["submittedDate", "Submitted date"],
      ["interviewDate", "Interview date"],
      ["interviewOutcome", "Interview outcome"],
      ["decisionReason", "Decision reason"],
      ["driverId", "Driver ID"],
    ),
  },
  conflicts: {
    title: "Conflict and eligibility report",
    build: conflicts,
    columns: cols(
      ["scheduleId", "Schedule ID"],
      ["travelDate", "Travel date"],
      ["departureTime", "Departure time"],
      ["arrivalDate", "Arrival date"],
      ["arrivalTime", "Arrival time"],
      ["status", "Status"],
      ["busNumber", "Bus number"],
      ["driverName", "Driver name"],
      ["routeCode", "Route code"],
      ["eligibilityChecked", "Eligibility checked"],
      ["result", "Result"],
      ["issueCount", "Issue count"],
      ["issues", "Issues"],
      ["conflictingScheduleIds", "Conflicting schedule IDs"],
    ),
  },
});
