// Public entry point of the Drivers module (AGENTS.md section 5.3).
// Other modules (for example Scheduling and Reporting) import only from here.
export {
  createDriver,
  evaluateDriverEligibility,
  getDriverAssignmentEligibility,
  getDriverIdForAccount,
  getDriverSummaries,
  listDrivers,
  lockDriverForAssignment,
} from "./service.js";
export { listReplacementCandidates } from "./candidates.js";
export {
  getAccountIdForDriver,
  listLicenseAlerts,
} from "./notification-queries.js";
