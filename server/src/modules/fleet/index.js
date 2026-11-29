// Public entry point of the Fleet module (AGENTS.md section 5.3).
// Other modules (for example Scheduling, Fuel and Reporting) import only from here.
export {
  evaluateBusEligibility,
  getBusAssignmentEligibility,
  getBusScheduleDefaults,
  getBusSummaries,
  listBuses,
  lockBusForAssignment,
} from "./service.js";
export { getBusRecordStates } from "./bus-records.js";
export { listMaintenanceDueAlerts } from "./maintenance-alerts.js";
// Read-only maintenance listing (used by Reporting).
export { listMaintenance } from "./maintenance-service.js";
