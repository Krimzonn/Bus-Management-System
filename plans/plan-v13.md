# Bus Management System — Implementation Plan v13

**Snapshot date:** 29 November 2026  
**Implementation slice:** Slice 13 — Operational Reports and Data Export  
**Status:** Implementation committed; final acceptance sign-off not confirmed

## 1. Objective

Implement operational reporting so authorized users can review relevant fleet and business information through read-only reports.

## 2. Scope

Provide reports covering relevant areas of the system, including:

- Fleet and bus information.
- Driver and license information.
- Scheduling and trip information.
- Fuel records and summaries.
- Maintenance records and summaries.
- Recruitment information.
- Relevant scheduling conflicts and eligibility information.

Additional requirements:

- Support appropriate date-range and domain-specific filters.
- Enforce role and capability permissions.
- Provide CSV export where supported.
- Keep reporting operations read-only.
- Use the existing application data rather than introducing separate or duplicate business records.
- Exclude passenger-booking reports because passenger booking is outside the project's scope.

## 3. Implementation Record

Reporting backend and frontend work was committed.

The reporting module provides a consolidated way to review operational information from the existing application modules. The reporting scope is intended to remain read-only and must respect the permissions of the requesting user.

## 4. Verification and Evidence

- Reporting backend work was committed.
- Reporting frontend integration was committed.
- Slice 13 changes were integrated into the main development branch.
- Final verification of report accuracy, role restrictions, filters, and CSV exports was not fully recorded in this historical plan.

## 5. Completion Criteria

- [x] Operational reporting implementation integrated.
- [x] Relevant report categories included.
- [x] Read-only reporting approach established.
- [x] Role-based access restrictions integrated.
- [x] CSV export functionality included where implemented.
- [ ] Report-by-report accuracy and permission tests recorded.
- [ ] Final team acceptance recorded.

## 6. Next Step

Proceed to **Slice 14 — Cross-Cutting User Experience and Interface Quality**.

This slice focuses on consistency, accessibility, responsiveness, and the overall usability of the application.
