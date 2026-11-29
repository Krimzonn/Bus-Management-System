import { Router } from "express";
import { requireAuthentication } from "../../middleware/authenticate.js";
import { requireCapability } from "../../middleware/authorize.js";
import { exportReport, runReport } from "./service.js";

// Express 5 forwards rejected async handlers to the app error handler, which
// maps errors that carry { status, code } to the standard JSON error shape.
// Reporting is read-only: only GET routes exist.
const router = Router();
const viewReports = requireCapability("view-reports");
const exportReports = requireCapability("export-reports");
const viewRecruitment = requireCapability("view-recruitment");

// The recruitment report contains applicant personal data, so it also needs the
// recruitment capability (Admin and Transportation Manager only).
function recruitmentGuard(req, res, next) {
  return req.params.type === "recruitment"
    ? viewRecruitment(req, res, next)
    : next();
}

router.use(requireAuthentication);

router.get("/:type", viewReports, recruitmentGuard, async (req, res) =>
  res
    .status(200)
    .json({ success: true, data: await runReport(req.params.type, req.query) }),
);

router.get(
  "/:type/export",
  exportReports,
  viewReports,
  recruitmentGuard,
  async (req, res) => {
    const { filename, csv } = await exportReport(req.params.type, req.query);
    return res
      .status(200)
      .set({
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      })
      .send(csv);
  },
);

export default router;
