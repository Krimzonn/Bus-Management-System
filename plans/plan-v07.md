# Bus Management System — Implementation Plan v07

**Snapshot date:** 28 November 2026  
**Implementation slice:** Slice 7 — Scheduling and Trip Management  
**Status:** Implemented and merged

## 1. Objective

Implement the scheduling module so authorized staff can create and manage operational trips while preventing invalid or conflicting assignments.

## 2. Scope

- Create, view, edit, and manage scheduled trips.
- Associate each trip with a date, time, bus, driver, and route.
- Support relevant trip statuses and lifecycle actions.
- Use default bus associations where applicable.
- Validate driver availability and license eligibility.
- Validate bus and route eligibility.
- Prevent overlapping assignments for the same bus or driver.
- Account for cross-date and overnight trips.
- Handle back-to-back trip scheduling rules.
- Revalidate important constraints when saving a schedule.
- Record significant scheduling changes in the audit system.
- Enforce role and capability permissions.

## 3. Implementation Record

The scheduling backend and frontend were implemented and integrated.

The module connects the fleet, driver, and route records into operational trips. Scheduling validation is designed to prevent conflicting bus and driver assignments and to ensure that assigned resources meet the required eligibility conditions.

## 4. Verification and Evidence

- Scheduling backend and frontend changes were committed.
- The implementation was integrated into the main development branch.
- Detailed evidence for every concurrency, overnight, and boundary-time scenario is not reproduced in this historical plan.

## 5. Completion Criteria

- [x] Trips can be created and managed.
- [x] Buses, drivers, and routes can be associated with trips.
- [x] Eligibility checks are integrated.
- [x] Scheduling conflict checks are implemented.
- [x] Trip lifecycle functionality is integrated.
- [x] Changes are merged.
- [ ] Full boundary and concurrency test evidence recorded.

## 6. Next Step

Proceed to **Slice 8 — Driver Replacement**.

The replacement workflow will help managers identify eligible drivers when an existing assignment needs to change.
