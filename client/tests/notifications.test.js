import test from "node:test";
import assert from "node:assert/strict";
import { ApiError, setCsrfToken } from "../src/services/api.js";
import {
  getUnreadCount,
  listNotifications,
  markNotificationRead,
} from "../src/features/notifications/notificationsApi.js";
import {
  dedupe,
  displayTitle,
  eventMeta,
  formatBadgeCount,
  formatRelativeTime,
  mergePage,
  notificationErrorMessage,
} from "../src/features/notifications/notificationModel.js";
import { CAPABILITIES, can } from "../src/utils/permissions.js";

test("badge count: hidden at zero, capped at 99+", () => {
  assert.equal(formatBadgeCount(0), "");
  assert.equal(formatBadgeCount(null), "");
  assert.equal(formatBadgeCount(-3), "");
  assert.equal(formatBadgeCount(1), "1");
  assert.equal(formatBadgeCount(99), "99");
  assert.equal(formatBadgeCount(100), "99+");
  assert.equal(formatBadgeCount(12345), "99+");
});

test("relative time", () => {
  const now = Date.parse("2026-12-01T12:00:00Z");
  const ago = (ms) => new Date(now - ms).toISOString();
  assert.equal(formatRelativeTime(ago(10_000), now), "Just now");
  assert.equal(
    formatRelativeTime(new Date(now + 5000).toISOString(), now),
    "Just now",
  );
  assert.equal(formatRelativeTime(ago(5 * 60_000), now), "5 min ago");
  assert.equal(formatRelativeTime(ago(3 * 3_600_000), now), "3 h ago");
  assert.equal(formatRelativeTime(ago(2 * 86_400_000), now), "2 d ago");
  assert.equal(formatRelativeTime("not a date", now), "—");
  assert.equal(formatRelativeTime(null, now), "—");
});

test("every backend event type has a presentation; unknown types fall back safely", () => {
  for (const type of [
    "schedule.assigned",
    "schedule.changed",
    "schedule.cancelled",
    "schedule.replacement_assigned",
    "license.expiring",
    "license.expired",
    "maintenance.upcoming",
    "maintenance.overdue",
    "application.status_changed",
  ]) {
    assert.notEqual(eventMeta(type).label, "Notification", type);
  }
  assert.deepEqual(eventMeta("something.new"), eventMeta(undefined));
  assert.equal(eventMeta("__proto__").label, "Notification");
  assert.equal(displayTitle({ eventType: "x", title: "  " }), "Notification");
  assert.equal(displayTitle({ title: "<b>Hi</b>" }), "<b>Hi</b>"); // plain text, never HTML
});

test("pages merge without duplicates and keep order", () => {
  const a = [{ id: "3" }, { id: "2" }];
  const b = [{ id: "2" }, { id: "1" }];
  assert.deepEqual(
    mergePage(a, b).map((i) => i.id),
    ["3", "2", "1"],
  );
  assert.deepEqual(
    dedupe([{ id: "1" }, { id: "1" }]).map((i) => i.id),
    ["1"],
  );
});

test("backend error codes map to readable text", () => {
  assert.match(
    notificationErrorMessage(new ApiError("NOTIFICATION_NOT_FOUND", 404)),
    /no longer available/,
  );
  assert.equal(
    notificationErrorMessage(new ApiError("CSRF_VALIDATION_FAILED", 403)),
    "Security check failed. Please try again.",
  );
  assert.equal(
    notificationErrorMessage(new Error("x")),
    "Something went wrong. Please try again.",
  );
});

test("notification requests use the shared session API with exact routes", async (t) => {
  const calls = [];
  setCsrfToken("test-token");
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, ...options });
    return {
      ok: true,
      json: async () => ({ success: true, data: { items: [], count: 0 } }),
    };
  });
  await listNotifications({ page: "2", limit: "20", unread: "" });
  await getUnreadCount();
  await markNotificationRead("17");
  assert.deepEqual(
    calls.map((c) => [c.method, c.url]),
    [
      ["GET", "/api/v1/notifications?page=2&limit=20"],
      ["GET", "/api/v1/notifications/unread-count"],
      ["POST", "/api/v1/notifications/17/read"],
    ],
  );
  for (const call of calls) {
    assert.equal(call.credentials, "include");
    assert.equal(call.headers["X-CSRF-Token"], "test-token");
  }
  assert.equal(calls[2].body, undefined);
  setCsrfToken(null);
});

test("frontend permission hints match migration 016", () => {
  const has = (role, capability) => can({ role }, capability);
  for (const role of [
    "admin",
    "administrative_staff",
    "transportation_manager",
    "driver",
    "applicant",
  ]) {
    assert.equal(has(role, CAPABILITIES.VIEW_OWN_NOTIFICATIONS), true, role);
    assert.equal(has(role, CAPABILITIES.UPDATE_OWN_NOTIFICATIONS), true, role);
  }
  for (const role of ["passenger", undefined, null]) {
    assert.equal(
      has(role, CAPABILITIES.VIEW_OWN_NOTIFICATIONS),
      false,
      String(role),
    );
  }
});
