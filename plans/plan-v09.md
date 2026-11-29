# Bus Management System — Implementation Plan v09

**Snapshot date:** 28 November 2026  
**Implementation slice:** Slice 9 — Recruitment and Applicant Management  
**Status:** Implemented and merged

## 1. Objective

Implement the recruitment workflow so applicants can submit applications and authorized staff can review and manage them.

## 2. Scope

- Allow applicants to register through the applicant registration workflow.
- Allow applicants to submit recruitment applications.
- Restrict applicants to viewing their own relevant application information.
- Allow authorized staff to view and manage applications.
- Support the application review lifecycle:
  - Submitted
  - Under Review
  - Test/Interview
  - Selected
  - Rejected
- Record relevant review notes.
- Prevent duplicate application submissions where required.
- Support the transition from selected applicants to driver registration.
- Preserve application status history.
- Record significant recruitment actions in the audit system.
- Enforce role and capability permissions.

## 3. Implementation Record

The recruitment backend and frontend were implemented and integrated.

The module supports applicant registration and application management. Authorized staff can review applications, update their statuses, and progress suitable applicants through the recruitment workflow.

Selected applicants can proceed to the driver-registration process without treating applicant records as ordinary driver records prematurely.

## 4. Verification and Evidence

- Recruitment implementation was committed and merged.
- Applicant-facing and staff-facing workflows were integrated.
- Detailed acceptance-test results are not reproduced in this historical plan.

## 5. Completion Criteria

- [x] Applicant registration is integrated.
- [x] Application submission is supported.
- [x] Applicant access is restricted appropriately.
- [x] Staff can review and update applications.
- [x] Application status history is supported.
- [x] Selected applicants can proceed to driver registration.
- [x] Changes are integrated.
- [ ] Full acceptance-test evidence recorded.

## 6. Next Step

Proceed to **Slice 10 — Maintenance Management**.

The maintenance module will track bus servicing and maintenance history.
