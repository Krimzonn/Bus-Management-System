# Bus Management System — Implementation Plan v14

**Snapshot date:** 29 November 2026  
**Implementation slice:** Slice 14 — Cross-Cutting User Experience and Interface Quality  
**Status:** In progress

## 1. Objective

Improve the consistency, usability, accessibility, responsiveness, and visual quality of the application without changing its established business workflows or backend architecture.

## 2. Scope

- Establish a consistent application-wide visual design system.
- Standardize colors, typography, surfaces, spacing, and reusable design tokens.
- Improve the application shell and navigation.
- Improve public landing and authentication interfaces.
- Improve dashboard and internal module interfaces.
- Migrate internal modules to the approved dark theme.
- Improve responsive behavior across desktop, tablet, and mobile layouts.
- Improve keyboard navigation, focus visibility, labels, and accessibility.
- Respect reduced-motion preferences.
- Introduce consistent glassmorphism where appropriate.
- Improve transitions and motion without interfering with functionality.
- Remove obsolete styles and resolve design-system conflicts.
- Preserve existing API behavior, permissions, validation, and business logic.
- Keep localization readiness in mind. Urdu and right-to-left support must not be claimed as complete unless separately implemented and verified.

## 3. Implementation Record

The frontend redesign is being delivered through smaller implementation phases.

### Phase 0 — Inspection and Mapping

- Existing frontend structure and module styles inspected.
- Shared components and styling dependencies identified.
- Existing responsiveness and accessibility concerns documented.

### Phase 1 — Global Design System

- Approved color palette and design tokens established.
- Global design-system foundations integrated.

### Phase 2 — Application Shell and Navigation

- Sidebar, topbar, navigation, and shell styling redesigned.
- Existing navigation and permission behavior preserved.

### Phase 3 — Landing and Authentication

- Public landing page and authentication interfaces redesigned.
- Existing login and registration workflows preserved.

### Phase 4 — Dashboard and Internal Module Design

- Dashboard and internal module visual improvements implemented.
- Existing module functionality preserved.

### Phase 5 — Final Polish and Migration

- **5.1 Critical fixes and build reliability:** completed.
- **5.2 Design foundations:** completed.
- **5.3 Dark-theme migration:** in progress.
  - 5.3.1 Routes: completed.
  - 5.3.2 Drivers, Driver Account Link, and Recruitment: completed.
  - 5.3.3 Maintenance, Fuel, and Buses: completed.
  - 5.3.4 Scheduling and Replacement, combined with 5.3.5 Reports and Audit: pending completion.
  - 5.3.6 Home, Accounts, Notifications, and Shell verification: pending.
  - 5.3.7 Global dark canvas and legacy CSS cleanup: pending.
- **5.4 Accessibility improvements:** pending.
- **5.5 Responsive design and mobile QA:** pending.
- **5.6 App-wide glassmorphism:** pending.
- **5.7 Motion and animation polish:** pending.
- **5.8 Cleanup and final QA:** pending.

## 4. Constraints

- Preserve all existing business logic and workflows.
- Do not change backend APIs or database behavior as part of visual redesign.
- Do not remove existing permission checks.
- Do not introduce unnecessary dependencies.
- Avoid unrelated refactoring.
- Verify CSS changes against the actual component structure.
- Keep dense data surfaces readable and avoid excessive visual effects.

## 5. Completion Criteria

- [x] Design system established.
- [x] Application shell redesigned.
- [x] Landing and authentication interfaces redesigned.
- [x] Dashboard and initial module redesign completed.
- [x] Critical frontend fixes implemented.
- [x] Design foundations implemented.
- [x] Dark migration batches 5.3.1, 5.3.2, and 5.3.3 completed.
- [ ] Remaining dark migration batches completed.
- [ ] Accessibility improvements completed.
- [ ] Responsive QA completed.
- [ ] Glassmorphism applied and verified.
- [ ] Motion polish completed.
- [ ] Final cleanup and QA completed.

## 6. Next Step

Complete the remaining Phase 5 frontend work, then record the final verification evidence for Slice 14.
