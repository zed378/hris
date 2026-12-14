# 2026-12-14 — Object scope and separation of duties

P3-20, P4-14, P5-21 and P1-20 follow [the shared specification](../specs/P3-20-object-scope-and-separation-of-duties.md), SECURITY/02 §§1(c), 5 and 7, PLAN/05 and PLAN/17 §1. Owner review is pending.

Leave and attendance share a query for the employee and current direct reports. The ledger query binds the balance to the selected employee. Only shift managers receive office networks. HR cannot enter or review their own punches. A transaction lock serializes use of the same photo within a tenant. A reused photo loses its reference and incurs a 50-point penalty. The offline retry path returns the original record.

Payroll decisions and worker completion check the expected status in the write. Only successful transitions emit the corresponding audit or event. Cancellation of an approved run requires approval permission. The unused PENDING_APPROVAL state is outside the specified allowlist and receives 409 pending clarification. Push deletion includes the caller's user ID. Registration and delivery share the service URL check.

## Regression evidence

`apps/web/test/object-scope.test.ts` uses real handlers, PostgreSQL and Redis. The worker checks call `finishRun` and `sendPush` directly inside tenant transactions. No notification was sent to an external service.

| Requirement | Failure observed before correction |
| --- | --- |
| FR1 | 200 for a colleague's ledger, an unknown balance and an empty parameter. Expected 404, 404 and 400. |
| FR2 | 5 requests instead of 3 for the lead and 5 instead of 4 for the unlinked approver. |
| FR3 | 3 schedules instead of 1, 2 and 0. An explicit out-of-scope filter returned 200 instead of 403. |
| FR4 | `expected { …(8) } to not have property "ipRanges"` |
| FR5 | Self-review returned 204 and manual self-entry returned 201. Both expected 403. |
| FR6 | Two punches retained one photo and the second lacked PHOTO_REUSED. |
| FR7 | APPROVED, PAID and CANCELLED returned 200. A missing run returned 500 (P2025). |
| FR8 | `expected [] to match object [ { …(3) }, { …(3) } ]` |
| FR9 | Late completion replaced CANCELLED with CALCULATED and wrote one calculation audit. Removing the four route status predicates produced 202, 200, 200 and 200 instead of 409. Restored all four and checked the diff. |
| FR10 | A colleague's deletion returned `removed: true`. |
| FR11 | Nine invalid registrations returned 201 instead of 400. Legacy pruning returned 0 instead of 1 with VAPID disabled. |

## Local checks and limits

All 25 web tests and 4 existing core trust tests passed. Both packages passed `tsc --noEmit`. The coordinator owns `pnpm verify`, shared task files, indexes and SECURITY/02. Node 26.10.0 is outside the repository's supported range. Initial cleanup left domain rows after tenant deletion. The fixture now explicitly clears domain tables. PostgreSQL refused deletion of append-only audit rows and rolled back that attempt. The temporary tenant data was cleaned up separately with the audit history preserved.

The schema has tenant-leading indexes but no dedicated photo-key or manager lookup index was found. Query plans at production volume remain unverified. Review `startRun` separately for a stale write at worker startup and `saveSubscription` for reassigning an existing endpoint to a different user. Neither is covered by the requested changes.

## Review and full verification (2026-12-15)

Review compared the own-punch addresses without regard to case and made a malformed leave date range answer 400. Both have a test seen to fail. `pnpm verify` passed on Node 24.18.0 together with the P1-19 change: 577 tests, 6 broker tests skipped without NATS.

Not settled: a run in `PENDING_APPROVAL` cannot be cancelled (409). No code sets that status today.
