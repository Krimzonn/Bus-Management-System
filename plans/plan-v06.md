# Bus Management System — Implementation Plan v06

**Snapshot date:** 27 November 2026  
**Implementation slice:** Slice 6 — Driver Management  
**Status:** Implemented and merged

## 1. Objective

Implement driver management so authorized staff can maintain driver profiles, employment status, and license information.

## 2. Scope

- View the driver list.
- Search and filter driver records.
- Create driver profiles.
- View and edit driver details.
- Manage driver status, including Available, On Leave, and Absent.
- Maintain unique driver-license information.
- Store license category and expiry date.
- Validate license category and validity for operational assignments.
- Archive driver records where permitted.
- Preserve historical references to drivers.
- Record important driver changes in the audit system.
- Enforce role and capability permissions.

## 3. Implementation Record

The driver-management backend and frontend were implemented and integrated.

Driver records provide the information needed by scheduling and replacement workflows. License category and validity information are particularly important when determining whether a driver is eligible for an assignment.

## 4. Verification and Evidence

- Backend and frontend changes were committed.
- Driver-management functionality was integrated into the main development branch.
- Detailed acceptance-test results are not reproduced in this historical plan.

## 5. Completion Criteria

- [x] Driver profiles can be managed.
- [x] Driver status can be maintained.
- [x] License details are stored.
- [x] License validity and category can support eligibility checks.
- [x] Access control is applied.
- [x] Changes are integrated into the main branch.
- [ ] Full acceptance-test evidence recorded.

## 6. Next Step

Proceed to **Slice 7 — Scheduling and Trip Management**.

Scheduling will connect buses, drivers, routes, and trip times while enforcing operational eligibility and conflict rules.
