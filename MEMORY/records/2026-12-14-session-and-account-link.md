# 2026-12-14 — Session rotation, employee identity and secret handling

P1-19, P2-11 and P6-25. [Specification](../specs/P1-19-session-account-link-and-secrets.md). Owner review pending.

## Changes

Rotation conditionally claims an unrevoked, unreplaced row. Losing the claim rolls back the new row and returns 409 without a cookie. A later reuse still revokes the family. The browser retries a conflict once. Admin verification reads the current account status by primary key.

Employee writes normalize email, check tenant duplicates and restrict assignment of the actor's login address to owners. Unchanged links remain editable. Import checks the file, the directory and the committing actor. Audit records an email change flag. Omitted PII fields retain their encrypted, masked and indexed values.

Bulk invitation requires a JSON object and at least one ID when the list is present. The settings screen already omits the list. Production email fallback fails without printing mail. Notification keys use SHA-256. The gateways share correlation ID validation. Audit cursors and attendance days are validated before querying. Compose requires five database passwords and publishes PostgreSQL on loopback.

## Observed failures before changes

| Requirement | Evidence |
| --- | --- |
| FR1 | Web returned `[200, 200]` instead of `[200, 409]`. |
| FR2 | Auth HTTP returned `[200, 401]` after the core change. The new browser test initially reported `refreshSession is not a function`. |
| FR3 | A signed session for a missing account returned 200 instead of 401. |
| FR4–5 | Create returned 201 and update returned 200 instead of 409 or 403. Bulk saved one row and preview reported zero errors. Commit saved three rows instead of one. |
| FR6–7 | `emailChanged` was absent. The check for unchanged tax ID ciphertext returned false. |
| FR8 | Both invalid requests returned 201 instead of 400. User count rose from one to two. |
| FR9–10 | Both event types produced one console call, `SENT` instead of `FAILED`, and a digest mismatch. |
| FR11 | Both web gateways accepted oversized IDs. Auth echoed 10,240 characters instead of 36. |
| FR12 | Compose config exited 0 for each empty password and failed the loopback assertion. |
| FR13 | Invalid cursor and days returned 500 instead of 400. |

## Local verification and limits

Vitest passed 14 web tests (`session-account.test.ts`), two auth HTTP tests (`rotation.test.ts`) and one core development preview test (`email-fallback.test.ts`). Real PostgreSQL and Redis were used. The invitation and reset tests pass real outbox payloads to the delivery function and capture output. Browser retry uses a supplied fetch function. No two-tab browser run was performed.

`docker compose -f ops/docker-compose.yml config --format json` with disposable values passed five required-variable checks and the loopback check. No containers were started. All four affected packages passed typecheck. ESLint passed on changed TypeScript files with an existing boundaries deprecation warning. Node 26.10.0 exceeds the repository engine range.

Only random tenant fixtures were authorized. The admin route test covers a missing account. A real active-to-inactive platform account transition remains untested. Synthetic tenant rows and dependent employee, import, notification and outbox fixtures were cleaned up. Append-only audit history remains.

The coordinator owns `pnpm verify`, shared task and memory indexes, and SECURITY/02 updates. Explicit review is required for auth and route builders. Before adding a per-tenant unique index on normalized email, resolve legacy duplicates. The application check alone permits concurrent creates to race. The accepted eight-hour admin TTL and access-token lifetime after suspension are unchanged.

## Review and full verification (2026-12-15)

Review added the missing test for a superuser deactivated while holding a live token, seen to fail. The Compose worker never received `RESEND_API_KEY`, `EMAIL_FROM`, `APP_BASE_URL` or the VAPID keys, so after FR9 every production email would have failed. They are now passed through, with `TRUST_PROXY` for web. `pnpm verify` passed on Node 24.18.0: 577 tests, 6 broker tests skipped without NATS.

Open: a unique index on the normalised email (F14), file storage volumes in Compose (P0-15).
