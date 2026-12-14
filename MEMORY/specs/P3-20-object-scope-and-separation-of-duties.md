# P3-20, P4-14, P5-21, P1-20 — Object Scope and Separation of Duties

Status: Implemented 2026-12-15. The owner asked for the merge after a summary of the findings and the new payroll and attendance rules.
Task: P3-20 (attendance), P4-14 (leave), P5-21 (payroll), P1-20 (push subscriptions)
Plan refs: docs/SECURITY/02 §1(c), §5, §7; docs/PLAN/05; docs/PLAN/17 §1

Found by a code reading on 2026-12-14. One spec because every item is the same class: the route permission is right, the object or state check behind it is missing.

## 1. Business Objective
An employee reads only their own records, a manager reads only their team's, and nobody decides their own attendance or undoes a payroll run others approved.

## 2. Actors
Employee, line manager, HR administrator, tenant owner; the worker that calculates payroll and sends push messages.

## 3. Functional Requirements

Leave (P4-14)
- FR1. `GET /api/leave/balances?ledgerFor=<balanceId>` returns the ledger only when that balance belongs to the employee whose balances the same request may read. Otherwise `404 NOT_FOUND`, the same answer as for an id that does not exist. `readLedger` takes the employee id, so no caller can forget it.
- FR2. `GET /api/leave/requests?scope=all` returns the whole tenant only to a holder of `leave.request.read.all`. A holder of `leave.request.read.team` alone receives: requests of employees whose current employment (`effectiveTo` null) has `managerId` equal to the caller's employee id, requests whose `currentApproverId` is the caller, and the caller's own. A caller with neither keeps today's behaviour (own list).

Attendance (P3-20)
- FR3. `GET /api/attendance/schedules`: without `attendance.shift.manage` or `attendance.record.read.all`, the result is the caller's own schedule, and another `employeeId` is `403 PERMISSION_DENIED`. `attendance.record.read.team` adds direct reports (same rule as FR2).
- FR4. `GET /api/attendance/work-sites`: `ipRanges` is returned only to a holder of `attendance.shift.manage`.
- FR5. `reviewPunch` refuses a decision on the reviewer's own punch, and a manual punch cannot be created for the actor's own employee record. Both `403 PERMISSION_DENIED`, no exception for HR or the owner, consistent with leave self-approval.
- FR6. A punch carrying a `photoKey` already stored on another punch of the tenant is still recorded (P14: scored, never rejected), but the photo is dropped and a `PHOTO_REUSED` flag with penalty 50 is added in place of `NO_PHOTO`.

Payroll (P5-21)
- FR7. `cancel`: DRAFT, CALCULATING, CALCULATED and FAILED need `payroll.run.execute`; APPROVED also needs `payroll.run.approve` (`403`); PAID and CANCELLED are refused `409 CONFLICT`. A missing run is `404`.
- FR8. `approve` and `cancel` write an audit row (`payroll.run.approved`, `payroll.run.cancelled`) with the previous status, and the reason for a cancellation.
- FR9. Every status change in this route and in `finishRun` is conditional on the status it was decided on (`updateMany` with the status in `where`). A run cancelled while the worker is calculating stays CANCELLED.

Push (P1-20)
- FR10. `DELETE /api/notifications/subscriptions` removes only a subscription of the calling user.
- FR11. A subscription endpoint must be `https`, default port, no credentials, and its host must be a known push service: `fcm.googleapis.com`, `*.push.services.mozilla.com`, `*.notify.windows.com`, `*.push.apple.com` (also `web.push.apple.com`). Anything else is `400 VALIDATION_FAILED`. The same check runs again before sending, so rows stored earlier are pruned rather than contacted.

## 4. Non-Functional Requirements
One extra indexed read per request at most. No behaviour change for the offline queue.

## 5. Dependencies
None. No new package or environment variable.

## 6. Database Changes
None. Rules are enforced in `packages/core` and the handlers.

## 7. API Contract
No new route and no manifest change. New refusals are listed in §3.

## 8. Frontend Changes
Add the Indonesian text for the `PHOTO_REUSED` flag wherever the other flag codes are mapped. Existing code mapping covers `403`, `404` and `409`.

## 9. Backend Changes
A shared helper for "direct reports of this employee" in `packages/core`, used by FR2 and FR3 through the module's public `index.ts`.

## 10. Authorization Rules
As in §3. Subscription and route permission are still checked first by `defineRoute`.

## 11. Validation
`ledgerFor` must be a UUID. The push host rule compares the parsed `URL.hostname`, with a leading dot for subdomains, so `evil-push.apple.com.example` does not pass.

## 12. Error Handling
Refusals use existing codes. No refusal says whether another employee's object exists, except FR3 which already received the id.

## 13. Edge Cases
A caller with no employee record; a former manager (employment closed); a punch resend with the same `dedupeKey` and photo must not be flagged as reuse; a push message for an endpoint removed by FR11.

## 14. Abuse Cases
Through the real handler, seen to fail first: colleague's ledger; team lead reading the whole tenant's leave; employee reading a colleague's schedule and `ipRanges`; HR approving their own punch; HR creating their own manual punch; replayed selfie; execute-only user cancelling APPROVED and PAID; worker finishing a cancelled run; user deleting a colleague's push subscription; endpoints `http://127.0.0.1`, `https://169.254.169.254`, `https://localhost`, `https://push.apple.com.example.org`, `https://user@fcm.googleapis.com`.

## 15. Logging and Audit
FR8. Never log the endpoint, coordinates or photo key.

## 16. Security Controls
docs/PLAN/17 §1 (RLS) does not cover any of this: it separates tenants, not colleagues.
