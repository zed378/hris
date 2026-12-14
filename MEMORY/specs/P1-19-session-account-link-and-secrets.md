# P1-19, P2-11, P6-25 — Session Rotation, Account Link and Secret Handling

Status: Implemented 2026-12-15. The owner asked for the merge after a summary of the findings and the new payroll and attendance rules.
Task: P1-19 (refresh rotation, admin session), P2-11 (employee email and PII columns), P6-25 (invitations, tokens in logs, deployment defaults)
Plan refs: docs/SECURITY/02 §3, §5, §8, §9, §18; docs/PLAN/06; docs/PLAN/20

Found by a code reading on 2026-12-14.

## 1. Business Objective
One refresh token yields one successor, an employee record cannot be attached to somebody else's login, and one-time links never reach a log.

## 2. Actors
Any signed-in user, HR administrator, superuser, operator deploying the Compose file.

## 3. Functional Requirements

Session (P1-19)
- FR1. Rotation claims the old token with a conditional update (`replacedByTokenId` null, `revokedAt` null). Of two concurrent refreshes with one token exactly one receives tokens. The other gets `409 CONFLICT`, its cookie is NOT cleared, its family is NOT revoked and no successor row of it remains. A later use of a rotated token is still reuse and still revokes the family.
- FR2. The browser client treats that `409` from `/api/auth/refresh` as "another tab was faster" and retries once. `apps/auth/src/routes.ts` maps the same error the same way.
- FR3. An admin-plane request is refused `401` when the superuser behind the token is no longer active or no longer exists.

Account link (P2-11)
- FR4. Self-service finds the employee record by email, so an email is an identity. Creating, updating, bulk-updating or importing an employee with an email another employee of the tenant already has (compared case-insensitively, trimmed) is a conflict (`409`, or a row error in bulk and import). Emails are stored lower-case from now on.
- FR5. An actor who does not hold `TENANT_OWNER` may not put their own login email on an employee record that does not already carry it: refused `403 PERMISSION_DENIED`, or a row error.
- FR6. An email change is audited: `employee.updated` gains `emailChanged: true`. The addresses themselves are not written.
- FR7. Updating one PII field leaves the others untouched. Today, sending only `nationalId` clears `taxId` and `bankAccount`, because `piiColumns` writes all three. An explicit `null` still clears that field.

Invitations, logs, deployment (P6-25)
- FR8. `POST /api/users/from-employees`: a malformed body is `400`, and an empty `employeeIds` array is `400`. Inviting everyone requires the field to be absent from a valid JSON object (check what the current screen sends and keep it working).
- FR9. With `NODE_ENV=production` and no email provider configured, the fallback transport refuses to send (delivery recorded as FAILED) and prints neither recipient nor body. Development output is unchanged.
- FR10. The notification dedupe key holds a SHA-256 digest of the token, not a prefix of it.
- FR11. A client-supplied `x-correlation-id` is accepted only when it matches `^[A-Za-z0-9._-]{8,64}$`; otherwise a new one is generated. One helper, used by both route builders and `apps/auth`.
- FR12. `ops/docker-compose.yml` has no default database password: every password is required with `:?`, and PostgreSQL is published on `127.0.0.1` only. `ops/.env.compose.example` and `ops/RUNBOOK.md` agree. `ops/docker-compose.dev.yml` is unchanged.
- FR13. Malformed cursors and numbers answer `400`, not `500`: `cursor` of the audit route and `days` of `GET /api/attendance/me`.

## 4. Non-Functional Requirements
FR3 adds one primary-key read per admin request.

## 5. Dependencies
None.

## 6. Database Changes
None. A unique index on `lower(email)` would be stronger, but may fail on existing data; propose it in the report. The concurrent-create window that leaves is accepted until then.

## 7. API Contract
No new route and no manifest change.

## 8. Frontend Changes
FR2, plus Indonesian text if a new error code or reason is added (none is expected).

## 9. Backend Changes
`packages/core/src/auth`, `packages/core/src/employee`, `packages/core/src/notification`, `packages/core/src/platform`, `packages/observability`, the two route builders.

## 10. Authorization Rules
FR3 and FR5.

## 11. Validation
FR4, FR8, FR11, FR13.

## 12. Error Handling
Existing codes only.

## 13. Edge Cases
Re-saving a record without changing its email must pass even if legacy duplicates exist. Two tabs refreshing together stay signed in. An HR administrator editing their own linked record, email unchanged, passes.

## 14. Abuse Cases
Through the real handler, seen to fail first: two parallel refreshes of one token; a deactivated superuser's token; HR without payroll access putting their email on a colleague's record by update, bulk update, create and import; NIK-only update keeping NPWP and bank account; `from-employees` with a broken body and an empty list; production fallback transport with captured stdout; a correlation id with a newline or 10 KB of text; bad cursor and days.

## 15. Logging and Audit
FR6, FR9, FR10. Never log tokens or email addresses.

## 16. Security Controls
Reuse detection (docs/SECURITY/02 §3(c)) depends on FR1 to be complete.

Accepted or out of scope: the 8-hour admin session and the 15-minute life of an access token after suspension are recorded decisions. An administrator who can both edit employees and invite users can still attach a mailbox they control; the audit rows show it.
