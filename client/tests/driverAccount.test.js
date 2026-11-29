import test from "node:test";
import assert from "node:assert/strict";
import { ApiError, setCsrfToken } from "../src/services/api.js";
import {
  getDriverAccountLink,
  setDriverAccountLink,
} from "../src/features/drivers/driverAccountApi.js";
import {
  accountLabel,
  driverAccountErrorMessage,
  eligibleAccounts,
} from "../src/features/drivers/driverAccountModel.js";

const accounts = [
  { id: "3", email: "zed@example.com", role: "driver", isActive: true },
  { id: "1", email: "amy@example.com", role: "driver", isActive: true },
  { id: "2", email: "off@example.com", role: "driver", isActive: false },
  {
    id: "4",
    email: "staff@example.com",
    role: "administrative_staff",
    isActive: true,
  },
  { id: "5", email: "norole@example.com", role: null, isActive: true },
  { id: "6", email: "app@example.com", role: "applicant", isActive: true },
];

test("only active Driver-role accounts are offered, sorted by email", () => {
  assert.deepEqual(
    eligibleAccounts(accounts).map((a) => a.id),
    ["1", "3"],
  );
});

test("the account already linked to this driver is not offered again", () => {
  assert.deepEqual(
    eligibleAccounts(accounts, "1").map((a) => a.id),
    ["3"],
  );
});

test("a bad account list yields no options instead of throwing", () => {
  assert.deepEqual(eligibleAccounts(undefined), []);
  assert.deepEqual(eligibleAccounts(null), []);
  assert.deepEqual(eligibleAccounts([null, undefined]), []);
});

test("account label shows email and id", () => {
  assert.equal(accountLabel(accounts[1]), "amy@example.com (ID 1)");
});

test("ineligible and already-linked accounts get readable messages", () => {
  assert.match(
    driverAccountErrorMessage(
      new ApiError("ACCOUNT_NOT_ELIGIBLE_FOR_DRIVER_LINK", 409),
    ),
    /Driver role/,
  );
  assert.match(
    driverAccountErrorMessage(
      new ApiError("DRIVER_ACCOUNT_ALREADY_LINKED", 409),
    ),
    /already linked to another driver/,
  );
  assert.match(
    driverAccountErrorMessage(new ApiError("DRIVER_ARCHIVED", 409)),
    /archived/,
  );
  assert.match(
    driverAccountErrorMessage(new ApiError("INVALID_INPUT", 400)),
    /Choose an account/,
  );
});

test("other codes fall back to the shared messages", () => {
  assert.equal(
    driverAccountErrorMessage(new ApiError("INSUFFICIENT_PERMISSION", 403)),
    "You do not have permission to do that.",
  );
  assert.equal(
    driverAccountErrorMessage(new Error("x")),
    "Something went wrong. Please try again.",
  );
});

test("account-link requests use the shared session API with exact routes and bodies", async (t) => {
  const calls = [];
  setCsrfToken("test-token");
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, ...options });
    return {
      ok: true,
      json: async () => ({
        success: true,
        data: { driverId: "5", userId: null },
      }),
    };
  });
  await getDriverAccountLink("5");
  await setDriverAccountLink("5", "12");
  await setDriverAccountLink("5", null);
  assert.deepEqual(
    calls.map((c) => [c.method, c.url]),
    [
      ["GET", "/api/v1/drivers/5/account"],
      ["PUT", "/api/v1/drivers/5/account"],
      ["PUT", "/api/v1/drivers/5/account"],
    ],
  );
  for (const call of calls) {
    assert.equal(call.credentials, "include");
    assert.equal(call.headers["X-CSRF-Token"], "test-token");
  }
  assert.deepEqual(JSON.parse(calls[1].body), { userId: "12" });
  assert.deepEqual(JSON.parse(calls[2].body), { userId: null });
  setCsrfToken(null);
});
