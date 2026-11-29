import test from "node:test";
import assert from "node:assert/strict";
import app from "../../app.js";
import { pool } from "../../database/db.js";
import { addDays, businessToday } from "../../utils/business-date.js";
import { REPORT_DEFINITIONS } from "./reports.js";
import { REPORT_TYPES } from "./validation.js";

// Needs a migrated database and an Admin account (same variables as
// auth.integration.test.js). Run it against a quiet development database: the
// read-only check compares table row counts before and after.
const email = process.env.TEST_AUTH_EMAIL;
const password = process.env.TEST_AUTH_PASSWORD;
const TEMP_PASSWORD = "Integration-Pass-123!";

async function openSession(base, userEmail, userPassword) {
  const csrfRes = await fetch(`${base}/auth/csrf`);
  const csrf = (await csrfRes.json()).data.csrfToken;
  let cookie = csrfRes.headers.getSetCookie()[0].split(";")[0];
  const loginRes = await fetch(`${base}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie,
      "X-CSRF-Token": csrf,
    },
    body: JSON.stringify({ email: userEmail, password: userPassword }),
  });
  assert.equal(loginRes.status, 200, `login failed for ${userEmail}`);
  cookie = loginRes.headers.getSetCookie()[0].split(";")[0];
  const token = (await loginRes.json()).data.csrfToken;
  return async (method, path, body) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
        "X-CSRF-Token": token,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* CSV */
    }
    return { status: res.status, body: json, text, headers: res.headers };
  };
}

const TABLES = [
  "fleet_buses",
  "drivers_drivers",
  "routes_routes",
  "scheduling_schedules",
  "fleet_maintenance_records",
  "fuel_purchases",
  "recruitment_applications",
  "audit_logs",
  "notifications_notifications",
];

test(
  "operational reports against PostgreSQL",
  { skip: !email || !password },
  async (t) => {
    const server = app.listen(0);
    const created = {
      accounts: [],
      buses: [],
      drivers: [],
      routes: [],
      records: [],
      fuel: [],
      schedules: [],
    };
    let admin;
    try {
      await new Promise((resolve) => server.once("listening", resolve));
      const base = `http://127.0.0.1:${server.address().port}/api/v1`;
      admin = await openSession(base, email, password);
      const stamp = Date.now();
      let sequence = 0;
      const today = businessToday();

      const ok = async (promise, status = 200) => {
        const res = await promise;
        assert.equal(res.status, status, res.text);
        return res.body.data;
      };
      const failsWith = async (promise, status, code) => {
        const res = await promise;
        assert.deepEqual(
          [res.status, res.body?.code],
          [status, code],
          res.text,
        );
      };
      async function account(role) {
        const userEmail = `it-rep-${role ?? "none"}-${stamp}-${(sequence += 1)}@example.com`;
        const { id } = await ok(
          admin("POST", "/accounts", {
            email: userEmail,
            password: TEMP_PASSWORD,
          }),
          201,
        );
        created.accounts.push(id);
        if (role) await ok(admin("PUT", `/accounts/${id}/role`, { role }));
        return {
          id,
          email: userEmail,
          call: await openSession(base, userEmail, TEMP_PASSWORD),
        };
      }
      const staff = await account("administrative_staff");
      const manager = await account("transportation_manager");
      const applicant = await account("applicant");

      // ---- fixture data, all private to this run ----
      const busNumber = `RP${stamp}`;
      const expiry = addDays(today, 900);
      const day = addDays(today, 600);
      const bus = await ok(
        manager.call("POST", "/buses", {
          busNumber,
          seatingCapacity: 40,
          requiredLicenseCategory: "HTV",
        }),
        201,
      );
      created.buses.push(bus.id);
      const driver = await ok(
        manager.call("POST", "/drivers", {
          fullName: `Report Driver ${stamp}`,
          licenseNumber: `RP-${stamp}`,
          licenseCategory: "HTV",
          licenseExpiryDate: expiry,
        }),
        201,
      );
      created.drivers.push(driver.id);
      const route = await ok(
        manager.call("POST", "/routes", {
          routeCode: `RP${stamp}`,
          name: "Report route",
          origin: "A",
          destination: "B",
        }),
        201,
      );
      created.routes.push(route.id);
      const schedule = await ok(
        manager.call("POST", "/schedules", {
          travelDate: day,
          departureTime: "10:00",
          arrivalTime: "14:00",
          busId: bus.id,
          driverId: driver.id,
          routeId: route.id,
        }),
        201,
      );
      created.schedules.push(schedule.id);

      const serviceA = addDays(today, -200);
      const serviceB = addDays(today, -199);
      const recordA = await ok(
        staff.call("POST", "/maintenance", {
          busId: bus.id,
          serviceDate: serviceA,
          maintenanceType: "Oil change",
          workDescription: "Changed oil",
          cost: 100,
          odometer: 1000,
          nextServiceDate: addDays(today, -1),
        }),
        201,
      );
      const recordB = await ok(
        staff.call("POST", "/maintenance", {
          busId: bus.id,
          serviceDate: serviceB,
          maintenanceType: "Brakes",
          workDescription: "New pads",
          cost: "50.50",
        }),
        201,
      );
      created.records.push(recordA.id, recordB.id);

      const fuelDates = [
        addDays(today, -300),
        addDays(today, -299),
        addDays(today, -298),
      ];
      const fuel = [];
      for (const [i, purchaseDate] of fuelDates.entries()) {
        const record = await ok(
          staff.call("POST", "/fuel", {
            busId: bus.id,
            purchaseDate,
            liters: 40,
            totalCost: 50,
            odometer: 1000 + i * 500,
          }),
          201,
        );
        fuel.push(record);
        created.fuel.push(record.id);
      }

      const application = await ok(
        applicant.call("POST", "/recruitment/own", {
          fullName: "Report Applicant",
          experience: "Five years driving heavy vehicles",
        }),
        201,
      );

      async function allRows(session, type, query = "") {
        const rows = [];
        let last;
        for (let page = 1; page <= 200; page += 1) {
          last = await ok(
            session("GET", `/reports/${type}?${query}&page=${page}&limit=100`),
          );
          rows.push(...last.rows);
          if (rows.length >= last.total || last.rows.length === 0) break;
        }
        return { rows, report: last };
      }

      // ---- access ----
      await t.test(
        "every report is available to Admin, Administrative Staff and Transportation Manager",
        async () => {
          for (const type of REPORT_TYPES) {
            for (const session of [
              admin,
              manager.call,
              ...(type === "recruitment" ? [] : [staff.call]),
            ]) {
              const data = await ok(session("GET", `/reports/${type}`));
              assert.equal(data.type, type);
              assert.ok(Array.isArray(data.rows));
              assert.ok(Array.isArray(data.columns));
              assert.equal(typeof data.summary, "object");
              assert.equal(data.page, 1);
              assert.equal(data.limit, 25);
              assert.match(data.asOf, /^\d{4}-\d{2}-\d{2}$/);
            }
          }
        },
      );

      await t.test(
        "the recruitment report needs recruitment access as well",
        async () => {
          await failsWith(
            staff.call("GET", "/reports/recruitment"),
            403,
            "INSUFFICIENT_PERMISSION",
          );
          await failsWith(
            staff.call("GET", "/reports/recruitment/export"),
            403,
            "INSUFFICIENT_PERMISSION",
          );
          await ok(
            manager
              .call("GET", "/reports/recruitment/export")
              .then((r) => ({ ...r, body: { data: null } })),
          );
        },
      );

      await t.test(
        "unauthenticated and unauthorised callers get nothing",
        async () => {
          for (const type of REPORT_TYPES) {
            for (const suffix of ["", "/export"]) {
              assert.equal(
                (await fetch(`${base}/reports/${type}${suffix}`)).status,
                401,
                `${type}${suffix}`,
              );
            }
          }
          for (const role of ["driver", "applicant", "passenger", null]) {
            const { call } = await account(role);
            for (const type of REPORT_TYPES) {
              await failsWith(
                call("GET", `/reports/${type}`),
                403,
                "INSUFFICIENT_PERMISSION",
              );
              await failsWith(
                call("GET", `/reports/${type}/export`),
                403,
                "INSUFFICIENT_PERMISSION",
              );
            }
          }
        },
      );

      await t.test("invalid requests", async () => {
        await failsWith(
          staff.call("GET", "/reports/bookings"),
          404,
          "UNKNOWN_REPORT",
        );
        await failsWith(
          staff.call("GET", "/reports/bookings/export"),
          404,
          "UNKNOWN_REPORT",
        );
        await failsWith(
          staff.call("GET", "/reports/fleet?status=bogus"),
          400,
          "INVALID_REPORT_FILTER",
        );
        await failsWith(
          staff.call("GET", "/reports/fleet?dateFrom=2026-01-01"),
          400,
          "INVALID_REPORT_FILTER",
        );
        await failsWith(
          staff.call("GET", "/reports/schedules?dateFrom=2026-02-30"),
          400,
          "INVALID_REPORT_FILTER",
        );
        await failsWith(
          staff.call(
            "GET",
            "/reports/schedules?dateFrom=2026-05-02&dateTo=2026-05-01",
          ),
          400,
          "INVALID_DATE_RANGE",
        );
        await failsWith(
          staff.call("GET", "/reports/fleet?page=0"),
          400,
          "INVALID_PAGINATION",
        );
        await failsWith(
          staff.call("GET", "/reports/fleet?limit=101"),
          400,
          "INVALID_PAGINATION",
        );
        await failsWith(
          staff.call("GET", "/reports/fleet/export?page=1"),
          400,
          "INVALID_REPORT_FILTER",
        );
      });

      // ---- the reports ----
      await t.test("fleet", async () => {
        const data = await ok(
          staff.call("GET", `/reports/fleet?busId=${bus.id}`),
        );
        assert.equal(data.total, 1);
        assert.equal(data.rows[0].busNumber, busNumber);
        assert.equal(data.rows[0].seatingCapacity, 40);
        assert.equal(data.summary.total, 1);
        assert.equal(
          (
            await ok(
              staff.call(
                "GET",
                `/reports/fleet?busId=${bus.id}&status=inactive`,
              ),
            )
          ).total,
          0,
        );
        assert.equal(
          (
            await ok(
              staff.call("GET", `/reports/fleet?busId=${bus.id}&status=active`),
            )
          ).total,
          1,
        );
        assert.equal(
          (
            await ok(
              staff.call(
                "GET",
                `/reports/fleet?busId=${bus.id}&requiredLicenseCategory=ltv`,
              ),
            )
          ).total,
          0,
        );
      });

      await t.test("drivers: the expiry range is inclusive", async () => {
        const at = (query) =>
          ok(
            staff.call(
              "GET",
              `/reports/drivers?driverId=${driver.id}&${query}`,
            ),
          );
        assert.equal((await at("")).rows[0].licenseNumber, `RP-${stamp}`);
        assert.equal(
          (await at(`dateFrom=${expiry}&dateTo=${expiry}`)).total,
          1,
        );
        assert.equal((await at(`dateFrom=${expiry}`)).total, 1);
        assert.equal((await at(`dateTo=${expiry}`)).total, 1);
        assert.equal((await at(`dateTo=${addDays(expiry, -1)}`)).total, 0);
        assert.equal((await at(`dateFrom=${addDays(expiry, 1)}`)).total, 0);
        assert.equal((await at("licenseStatus=valid")).total, 1);
        assert.equal((await at("licenseStatus=expired")).total, 0);
        assert.equal((await at("status=absent")).total, 0);
      });

      await t.test("schedules: the date range is inclusive", async () => {
        const at = (query) =>
          ok(staff.call("GET", `/reports/schedules?busId=${bus.id}&${query}`));
        const data = await at(`dateFrom=${day}&dateTo=${day}`);
        assert.equal(data.total, 1);
        assert.deepEqual(
          [
            data.rows[0].scheduleId,
            data.rows[0].departureTime,
            data.rows[0].arrivalTime,
            data.rows[0].routeCode,
          ],
          [schedule.id, "10:00", "14:00", `RP${stamp}`],
        );
        assert.equal((await at(`dateFrom=${addDays(day, 1)}`)).total, 0);
        assert.equal((await at(`dateTo=${addDays(day, -1)}`)).total, 0);
        assert.equal((await at("status=completed")).total, 0);
        assert.equal(
          (
            await at(
              `status=scheduled&driverId=${driver.id}&routeId=${route.id}`,
            )
          ).total,
          1,
        );
      });

      await t.test(
        "fuel: inclusive dates, exact totals and the archive policy",
        async () => {
          const at = (query) =>
            ok(staff.call("GET", `/reports/fuel?busId=${bus.id}&${query}`));
          let data = await at(
            `dateFrom=${fuelDates[1]}&dateTo=${fuelDates[1]}`,
          );
          assert.deepEqual(
            [
              data.total,
              data.summary.recordCount,
              data.summary.totalLiters,
              data.summary.totalCost,
            ],
            [1, 1, "40.00", "50.00"],
          );
          data = await at(`dateFrom=${fuelDates[0]}&dateTo=${fuelDates[1]}`);
          assert.deepEqual(
            [data.total, data.summary.totalLiters, data.summary.totalCost],
            [2, "80.00", "100.00"],
          );
          data = await at("");
          assert.deepEqual(
            [data.total, data.summary.totalLiters, data.summary.totalCost],
            [3, "120.00", "150.00"],
          );
          assert.equal(data.summary.efficiency.status, "ok");
          assert.equal(data.summary.efficiency.distance, 1000);

          await ok(admin("POST", `/fuel/${fuel[2].id}/archive`));
          data = await at("");
          assert.deepEqual([data.total, data.summary.recordCount], [2, 2]);
          data = await at("archived=all");
          assert.deepEqual([data.total, data.summary.recordCount], [3, 3]);
          assert.equal(
            data.rows.some((r) => r.archived),
            true,
          );
          await failsWith(
            staff.call("GET", `/reports/fuel?busId=${bus.id}&archived=true`),
            400,
            "INVALID_REPORT_FILTER",
          );
        },
      );

      await t.test(
        "maintenance: inclusive service dates, due status and exact cost",
        async () => {
          const at = (query) =>
            ok(
              staff.call(
                "GET",
                `/reports/maintenance?busId=${bus.id}&${query}`,
              ),
            );
          let data = await at("");
          assert.deepEqual([data.total, data.summary.totalCost], [2, "150.50"]);
          assert.deepEqual(data.summary.byDueStatus, {
            overdue: 1,
            upcoming: 0,
            none: 1,
          });
          data = await at(`dateFrom=${serviceB}&dateTo=${serviceB}`);
          assert.deepEqual(
            [data.total, data.rows[0].maintenanceType],
            [1, "Brakes"],
          );
          data = await at(`dateFrom=${serviceA}&dateTo=${serviceB}`);
          assert.equal(data.total, 2);
          data = await at("status=overdue");
          assert.deepEqual(
            [data.total, data.rows[0].maintenanceType, data.summary.totalCost],
            [1, "Oil change", "100.00"],
          );
          assert.equal((await at(`dateTo=${addDays(serviceA, -1)}`)).total, 0);
        },
      );

      await t.test(
        "recruitment includes the applicant on the submission date",
        async () => {
          const { rows } = await allRows(
            manager.call,
            "recruitment",
            `dateFrom=${today}&dateTo=${today}&status=submitted`,
          );
          const row = rows.find((r) => r.applicationId === application.id);
          assert.ok(row, "the new application is listed");
          assert.deepEqual(
            [row.applicantEmail, row.fullName, row.status, row.submittedDate],
            [applicant.email, "Report Applicant", "submitted", today],
          );
          const none = await ok(
            manager.call(
              "GET",
              `/reports/recruitment?dateTo=${addDays(today, -1)}&status=submitted&limit=100`,
            ),
          );
          assert.equal(
            none.rows.some((r) => r.applicationId === application.id),
            false,
          );
        },
      );

      await t.test(
        "conflicts: a clean trip is OK; later changes surface as issues",
        async () => {
          const at = (query) =>
            ok(
              staff.call(
                "GET",
                `/reports/conflicts?busId=${bus.id}&dateFrom=${day}&dateTo=${day}&${query}`,
              ),
            );
          let data = await at("result=all");
          assert.deepEqual(
            [data.total, data.rows[0].result, data.rows[0].issues],
            [1, "OK", ""],
          );
          assert.equal((await at("")).total, 0); // default shows issues only

          await ok(
            manager.call("PATCH", `/routes/${route.id}/status`, {
              status: "blocked",
            }),
          );
          await ok(
            manager.call("PATCH", `/buses/${bus.id}/status`, {
              status: "under_maintenance",
            }),
          );
          data = await at("");
          assert.equal(data.total, 1);
          assert.equal(
            data.rows[0].issues,
            "BUS_UNDER_MAINTENANCE; ROUTE_BLOCKED",
          );
          assert.equal(data.rows[0].eligibilityChecked, true);
          assert.deepEqual(
            [data.summary.evaluated, data.summary.withIssues],
            [1, 1],
          );
          assert.deepEqual(data.summary.byIssue, {
            BUS_UNDER_MAINTENANCE: 1,
            ROUTE_BLOCKED: 1,
          });

          await ok(manager.call("POST", `/schedules/${schedule.id}/cancel`));
          assert.equal((await at("result=all")).total, 0); // cancelled trips are history, not conflicts
        },
      );

      // ---- CSV ----
      await t.test(
        "CSV exports match the reports and their filters",
        async () => {
          const filters = {
            fleet: `busId=${bus.id}`,
            drivers: `driverId=${driver.id}`,
            schedules: `busId=${bus.id}`,
            fuel: `busId=${bus.id}&archived=all`,
            maintenance: `busId=${bus.id}`,
            recruitment: `dateFrom=${today}&dateTo=${today}&status=submitted`,
            conflicts: `busId=${bus.id}&result=all`,
          };
          for (const type of REPORT_TYPES) {
            const session = type === "recruitment" ? manager.call : staff.call;
            const res = await session(
              "GET",
              `/reports/${type}/export?${filters[type]}`,
            );
            assert.equal(res.status, 200, `${type}: ${res.text}`);
            assert.match(
              res.headers.get("content-type"),
              /^text\/csv; charset=utf-8/,
            );
            assert.match(
              res.headers.get("content-disposition"),
              new RegExp(
                `^attachment; filename="${type}-report-\\d{4}-\\d{2}-\\d{2}\\.csv"$`,
              ),
            );
            assert.equal(res.headers.get("cache-control"), "no-store");
            assert.equal(res.text.charCodeAt(0), 0xfeff);
            const lines = res.text.slice(1).split("\r\n");
            assert.equal(lines.at(-1), "");
            assert.equal(
              lines[0],
              REPORT_DEFINITIONS[type].columns.map((c) => c.label).join(","),
              `${type} header`,
            );
            const json = await allRows(session, type, filters[type]);
            assert.equal(
              lines.length - 2,
              json.report.total,
              `${type} row count`,
            );
          }
          const fleetCsv = (
            await staff.call("GET", `/reports/fleet/export?busId=${bus.id}`)
          ).text;
          assert.equal(fleetCsv.split("\r\n").length, 3);
          assert.ok(fleetCsv.includes(busNumber));
          // A filter that matches nothing exports the header only.
          const empty = (
            await staff.call(
              "GET",
              `/reports/fleet/export?busId=${bus.id}&status=inactive`,
            )
          ).text;
          assert.equal(empty.slice(1).split("\r\n").length, 2);
        },
      );

      // ---- read-only ----
      await t.test(
        "running and exporting every report changes no data",
        async () => {
          const count = async (table) =>
            Number(
              (await pool.query(`SELECT COUNT(*) FROM ${table}`)).rows[0].count,
            );
          const before = Object.fromEntries(
            await Promise.all(
              TABLES.map(async (table) => [table, await count(table)]),
            ),
          );
          for (const type of REPORT_TYPES) {
            await ok(manager.call("GET", `/reports/${type}`));
            assert.equal(
              (await manager.call("GET", `/reports/${type}/export`)).status,
              200,
            );
          }
          const after = Object.fromEntries(
            await Promise.all(
              TABLES.map(async (table) => [table, await count(table)]),
            ),
          );
          assert.deepEqual(after, before);
          // There is no way to write through the reports API.
          for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
            assert.equal(
              (await admin(method, "/reports/fleet", {})).status,
              404,
              method,
            );
          }
        },
      );
    } finally {
      // Records are never deleted: test data is archived or cancelled, accounts deactivated.
      if (admin) {
        for (const id of created.schedules)
          await admin("POST", `/schedules/${id}/cancel`);
        for (const id of created.fuel)
          await admin("POST", `/fuel/${id}/archive`);
        for (const id of created.records)
          await admin("POST", `/maintenance/${id}/archive`);
        for (const kind of ["buses", "drivers", "routes"]) {
          for (const id of created[kind])
            await admin("POST", `/${kind}/${id}/archive`);
        }
        for (const id of created.accounts)
          await admin("PATCH", `/accounts/${id}/status`, { isActive: false });
      }
      await new Promise((resolve, reject) =>
        server.close((e) => (e ? reject(e) : resolve())),
      );
    }
  },
);
