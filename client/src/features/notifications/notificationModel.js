// Constants, presentation mapping and formatting for notifications. The backend
// owns notification text; this file only decides how it is shown. Nothing here
// is business logic.

import { ApiError, errorMessage } from "../../services/api.js";

export const PAGE_SIZE = 20;
export const EXIT_MS = 160;

/* ---- Error text. Codes come from the backend; wording lives only here. ---- */

const NOTIFICATION_ERRORS = {
  NOTIFICATION_NOT_FOUND:
    "This notification is no longer available. Refresh the list.",
  INVALID_NOTIFICATION_ID: "This notification could not be identified.",
  INVALID_NOTIFICATION_FILTER:
    "The notifications could not be filtered. Try again.",
  INVALID_PAGINATION:
    "That page of notifications is not available. Refresh the list.",
  INSUFFICIENT_PERMISSION: "You do not have access to notifications.",
};

export function notificationErrorMessage(error) {
  if (
    error instanceof ApiError &&
    Object.hasOwn(NOTIFICATION_ERRORS, error.code)
  ) {
    return NOTIFICATION_ERRORS[error.code];
  }
  return errorMessage(error);
}

/* ---- Event presentation (event types that exist in the backend) ---- */

const FALLBACK_META = { label: "Notification", icon: "bell", tone: "grey" };

const EVENT_META = Object.freeze({
  "schedule.assigned": { label: "Trip", icon: "calendar", tone: "navy" },
  "schedule.changed": { label: "Trip", icon: "calendar", tone: "amber" },
  "schedule.cancelled": { label: "Trip", icon: "ban", tone: "grey" },
  "schedule.replacement_assigned": {
    label: "Trip",
    icon: "users",
    tone: "navy",
  },
  "license.expiring": { label: "License", icon: "alert", tone: "amber" },
  "license.expired": { label: "License", icon: "alert", tone: "red" },
  "maintenance.upcoming": {
    label: "Maintenance",
    icon: "wrench",
    tone: "amber",
  },
  "maintenance.overdue": { label: "Maintenance", icon: "wrench", tone: "red" },
  "application.status_changed": {
    label: "Application",
    icon: "file",
    tone: "navy",
  },
});

// Unknown or missing event types render with a generic fallback.
export function eventMeta(eventType) {
  return typeof eventType === "string" && Object.hasOwn(EVENT_META, eventType)
    ? EVENT_META[eventType]
    : FALLBACK_META;
}

/* ---- Text helpers (content is untrusted: always rendered as plain text) ---- */

export const displayTitle = (n) =>
  typeof n?.title === "string" && n.title.trim()
    ? n.title
    : eventMeta(n?.eventType).label;

export const displayMessage = (n) =>
  typeof n?.message === "string" ? n.message : "";

/* ---- Counts ---- */

export function formatBadgeCount(count) {
  if (!Number.isFinite(count) || count <= 0) return "";
  return count > 99 ? "99+" : String(count);
}

/* ---- Dates ---- */

const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const fullFmt = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

function toTime(value) {
  const time = value ? new Date(value).getTime() : Number.NaN;
  return Number.isNaN(time) ? null : time;
}

export function formatRelativeTime(value, now = Date.now()) {
  const time = toTime(value);
  if (time === null) return "—";
  const diff = now - time;
  if (diff < 60_000) return "Just now"; // also covers small clock differences
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} d ago`;
  return dateFmt.format(new Date(time));
}

export function formatFullDateTime(value) {
  const time = toTime(value);
  return time === null ? "" : fullFmt.format(new Date(time));
}

/* ---- List helpers ---- */

// Appends a page without duplicating items already shown (a new notification
// arriving between two page requests shifts later pages).
export function mergePage(existing, incoming) {
  const seen = new Set(existing.map((item) => item.id));
  const merged = [...existing];
  for (const item of incoming) {
    if (item && !seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

// The first page replaces the list, still guarding against duplicate ids.
export const dedupe = (items) => mergePage([], items);
