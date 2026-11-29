// Notification API calls (Slice 12). Every request goes through the shared
// apiRequest, so session, CSRF and 401 handling are unchanged.
//
//   GET  /notifications               ?page &limit  -> { items, page, limit, total }
//   GET  /notifications/unread-count                -> { count }
//   POST /notifications/:id/read      (no body)     -> the notification

import { apiRequest } from "../../services/api.js";

function query(filters = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && value !== "")
      params.set(key, value);
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

export const listNotifications = (filters) =>
  apiRequest(`/notifications${query(filters)}`);

export const getUnreadCount = () => apiRequest("/notifications/unread-count");

export const markNotificationRead = (id) =>
  apiRequest(`/notifications/${encodeURIComponent(id)}/read`, {
    method: "POST",
  });
