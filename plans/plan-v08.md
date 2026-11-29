# Bus Management System — Implementation Plan v08

**Snapshot date:** 28 November 2026  
**Implementation slice:** Slice 8 — Driver Replacement  
**Status:** Implemented and merged

## 1. Objective

Implement a driver-replacement workflow that helps authorized managers identify suitable replacement drivers for scheduled trips.

## 2. Scope

- Identify the scheduled trip requiring a replacement.
- Find drivers who may be eligible for that trip.
- Consider driver status and availability.
- Check license validity and required license category.
- Check for conflicting driver assignments.
- Exclude unavailable or ineligible drivers.
- Explain when no suitable replacement is available.
- Allow an authorized manager to select a replacement.
- Revalidate eligibility when the replacement is saved.
- Preserve the replacement history.
- Record replacement activity in the audit system.
- Enforce role and capability permissions.

## 3. Implementation Record

The replacement functionality was implemented and integrated with scheduling and driver-management data.

Replacement suggestions are based on operational eligibility rather than simply listing every driver. The final selection remains an authorized management decision, and eligibility must be checked again when the replacement is committed.

## 4. Verification and Evidence

- Backend and frontend replacement changes were committed.
- The implementation was integrated into the main development branch.
- Detailed acceptance-test results for all replacement edge cases are not reproduced in this historical plan.

## 5. Completion Criteria

- [x] Replacement candidates can be identified.
- [x] Driver availability and license eligibility are considered.
- [x] Scheduling conflicts are considered.
- [x] Managers can select a replacement.
- [x] Eligibility is revalidated when saving.
- [x] Replacement history is supported.
- [x] Changes are integrated.
- [ ] Full acceptance-test evidence recorded.

## 6. Next Step

Proceed to **Slice 9 — Recruitment and Applicant Management**.

The recruitment module will manage applicants and support the transition from selected applicants to driver records.
