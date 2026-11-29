// Driver account-link API calls. Every request goes through the shared
// apiRequest, so session, CSRF and 401 handling are unchanged.
//
//   GET /drivers/:id/account   -> { driverId, userId }   (userId is null when not linked)
//   PUT /drivers/:id/account   { userId: "<account id>" | null } -> { driverId, userId }
//
// Both routes require the manage-internal-accounts capability (Admin only).

import { apiRequest } from "../../services/api.js";

const id = (value) => encodeURIComponent(value);

export const getDriverAccountLink = (driverId) =>
  apiRequest(`/drivers/${id(driverId)}/account`);

// userId: an account id (string) to link or replace, or null to unlink.
export const setDriverAccountLink = (driverId, userId) =>
  apiRequest(`/drivers/${id(driverId)}/account`, {
    method: "PUT",
    body: { userId },
  });
