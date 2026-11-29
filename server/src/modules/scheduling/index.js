// Public entry point of the Scheduling module (AGENTS.md section 5.3).
// The notification seam and one read-only query are exposed: no other module may
// write schedules (ADR-004).
export { setScheduleNotifier } from "./notification-seam.js";
// Read-only schedule listing (used by Reporting).
export { listSchedules } from "./service.js";
