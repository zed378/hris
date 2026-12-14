# P1-21 — Refresh conflicts after rotation

Status: Implemented. The owner approved the policy on 2026-12-15.
Task: TASKS/PHASE-1-CORE-PLATFORM.md P1-21
Plan refs: docs/PLAN/06 §3.5, docs/PLAN/17 §§1–2, docs/SECURITY/02 §2

## 1. Business Objective
Prevent an unexpected sign-out when two browser requests overlap. The reported delay was 200 ms.

## 2. Actors
Tenant users, browser tabs and security operators.

## 3. Functional Requirements
Follow ADR-041. Refuse every replaced credential. Preserve explicit session termination.

## 4. Non-Functional Requirements
Use a single clock and a fixed interval. Duplicate requests must never extend it.

## 5. Dependencies
P1-19 supplies the existing conflict response and browser retry.

## 6. Database Changes
None. Existing tenant isolation rules apply.

## 7. API Contract
Keep the current endpoints, envelopes and cookie scope.

## 8. Frontend Changes
Retry a conflict after 200, 600 and 1,500 ms, then give up.

## 9. Backend Changes
Both HTTP entry points must enforce the same policy. Both call `refresh()` in `packages/core`.

## 10. Authorization Rules
No new permissions. A terminated session stays terminated.

## 11. Validation
Preserve existing input checks.

## 12. Error Handling
A conflict must carry neither credentials nor a cookie update. Keep revoked sessions distinct from conflicts.

## 13. Edge Cases
Cover repeated conflicts, session termination and the exact time boundary.

## 14. Abuse Cases
Track the residual theft risk in ADR-041 and docs/SECURITY/02 §2.

## 15. Logging and Audit
Operators need a searchable event without credentials or personal data. Preserve the existing reuse audit.

## 16. Security Controls
Only one rotation may succeed. A duplicate must never authorize access.

## 17. Testing Strategy
Separate browser response handling from real HTTP verification in both applications. Use isolated tenants for integration tests.

## 18. Acceptance Criteria
The browser can recover after a conflict. Both services enforce the approved policy and preserve audit evidence.

## 19. Definition of Done
Require observed failing and passing HTTP tests, package checks, updated security references and explicit authentication review.

## 20. Implementation Sequence
Record the decision, verify client behavior, then require server test evidence before marking the task complete.

## 21. Rollback Strategy
Restore the previous policy without a data migration. Keep audit history intact.

## 22. Technical Risks
The browser may receive a conflict before it has applied the successful response's cookie. The delayed retries cover a cookie that arrives within 2.3 seconds.
