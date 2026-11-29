// Public entry point of the Routes module (AGENTS.md section 5.3).
// Other modules (for example Scheduling and Reporting) import only from here.
export {
  evaluateRouteEligibility,
  getRouteAssignmentEligibility,
  getRouteSummaries,
  listRoutes,
  listSelectableRoutes,
  lockRouteForAssignment,
} from "./service.js";
