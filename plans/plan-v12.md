# Bus Management System — Implementation Plan v12

**Snapshot date:** 29 November 2026  
**Implementation slice:** Slice 12 — Notifications  
**Status:** Backend and frontend implementation committed; final acceptance not confirmed

## 1. Objective

Implement an in-app notification system that informs users about relevant operational events and changes.

## 2. Scope

- Store notifications for individual users.
- Display a user's notification list.
- Support unread and read notification states.
- Allow users to mark notifications as read.
- Notify drivers about relevant scheduling events.
- Notify replacement drivers when an assignment is transferred to them.
- Notify authorized administrative users about relevant license-expiry events.
- Notify authorized administrative users about upcoming or overdue maintenance.
- Notify applicants when their application status changes.
- Ensure notification generation does not unnecessarily interrupt the primary business operation.
- Enforce user-specific notification access.

## 3. Implementation Record

The notification backend and frontend were implemented and committed.

The module provides in-app notifications associated with individual users and supports the relevant notification states and workflows.

The planned notification scope is limited to in-app notifications. SMS, email, and WhatsApp delivery are not included in this slice.

## 4. Verification and Evidence

- Notification backend work was committed.
- Notification frontend integration was committed.
- Notification-related work was integrated into the main development branch.
- Final end-to-end acceptance evidence for every notification trigger was not fully recorded in this historical plan.

## 5. Completion Criteria

- [x] User-specific notification storage implemented.
- [x] Notification listing integrated.
- [x] Read and unread states supported.
- [x] Relevant operational notification triggers integrated.
- [x] Frontend notification interface integrated.
- [x] Access to notifications is user-specific.
- [ ] Final trigger-by-trigger acceptance evidence recorded.

## 6. Next Step

Proceed to **Slice 13 — Operational Reports and Data Export**.

The reporting module will provide authorized users with read-only views of operational information.
