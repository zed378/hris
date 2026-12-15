# Changelog

What changed and roughly when, coarser than the records. For *why*, follow the link to the record.

Keep a Changelog conventions, grouped by date until releases exist. There is no release yet.

Entries before 2026-09-13 are **reconstructed** from commit messages and `docs/PLAN/13`; they summarise, and the commits are the authority.

---

## Unreleased

### 2026-12-15 — Forms point at the field that is wrong

A validation error from the server now appears under its field and moves focus there, with the rest in a summary. Loading, success and error messages are announced to screen readers on every page. The tenant status change in `/admin` asks for its reason in the page rather than in a browser prompt. [Record](./records/2026-12-15-announcements-and-field-errors.md)

### 2026-12-15 — Personal pages fit a phone

My attendance, my leave and my payslips stack their rows on phones, and a failed load says so instead of showing an empty list. [Record](./records/2026-12-15-pocket-pages.md)

### 2026-12-15 — Uploaded files survive a container replacement

Compose keeps photos, documents and leave attachments on a shared volume, and the backup profile archives them. The proxy accepts 11 MB for documents and imports and 6 MB for leave attachments. An existing deployment must copy its files first (`ops/RUNBOOK.md` §6). [Record](./records/2026-12-15-compose-storage.md)

### 2026-12-15 — Two tabs no longer end a session

A refresh token used again within 10 seconds of its rotation is refused but no longer signs the user out. Later use still revokes the whole session. [Record](./records/2026-12-15-refresh-grace.md)

### 2026-12-15 — Fixes from the browser check

Offline punches carry their owner and are sent again after reconnecting. A refused punch says so instead of promising a retry. Employees see HR decisions on their punches. Audit entries, roles and leave ledger notes are shown in Indonesian, and page titles survive navigation. [Record](./records/2026-12-14-browser-checks.md)

### 2026-12-15 — Security fixes from the code audit

**Access** ([record](./records/2026-12-14-object-scope.md))
- Leave ledgers, team leave lists, schedules and office network ranges follow the caller's scope.
- Nobody reviews or enters their own punch. A reused photo is dropped and scored.
- A paid payroll run cannot be cancelled, and cancelling an approved run needs the approval permission. Both decisions are audited.
- Push endpoints are limited to known push services and removed only by their owner.

**Sessions and data** ([record](./records/2026-12-14-session-and-account-link.md))
- Two concurrent refreshes yield one session successor. A deactivated superuser loses access at once.
- An employee email is unique per tenant in the application, and only the owner can put their own address on a record.
- Changing one of NIK, NPWP or bank account no longer erases the others.
- Production no longer prints emails when no provider is set. Compose requires every database password and passes the email and push settings to the worker.

### 2026-12-14 — Vulnerable dependencies updated, CI seeds its database

All 57 advisories from the first hosted audit are closed by updates within current major versions and one override. CI seeds the module catalogue that the auth tests need. [Record](./records/2026-12-14-p0-09-ci-workflow.md)

### 2026-12-14 — P0-09 CI workflow repaired (reopened)

GitHub had rejected the workflow file, so no CI job ever ran. The repaired file passes actionlint. Hosted runs, failing-PR checks and branch protection remain open. [Record](./records/2026-12-14-p0-09-ci-workflow.md)

### 2026-12-14 — PF-06 focus visibility, PF-07 page titles (PF-07 WIP)

Links and controls show a focus outline, the tenant shell starts with a skip link, and the main navigation is labelled. Every page sets its own title and receives focus on its heading after navigation. The screen reader check remains open. [Record](./records/2026-12-14-pf-06-pf-07-accessibility.md)

### 2026-12-14 — P5-16 / P6-19: payslip and ownership tests

**Security tests** — ([record](./records/2026-12-14-payslip-and-ownership-tests.md))
- Real-handler payslip coverage proves own-only reads, tenant isolation, and the tenant-scoped boundary of `payroll.payslip.read.all`.
- Dynamic `.own`/`.team` routes are enumerated from route files and the manifest; each current route has a gateway refusal test for a resource owned by a second employee.

### 2026-12-14 — PF-03 tables at phone width (WIP)

All 17 tables scroll inside `DataTable` and label their columns for screen readers. A test refuses a raw `<table>` elsewhere. The 360 px check of the full signed-in pages remains open. [Record](./records/2026-12-14-pf-03-scrolling-tables.md)

### 2026-12-14 — P3-18 office network on PostgreSQL

Seven integration tests run `checkOfficeNetwork` against PostgreSQL through `withTenant()`. No production change. [Record](./records/2026-12-14-office-network.md)

### 2026-12-14 — PF-20 Indonesian messages (WIP)

The frontend maps API error codes, reasons and attendance flags to Indonesian. Role and special-access refusals use readable permission labels. Added catalogue and client-source checks. The manual flow review remains open.

### 2026-12-14 — PF-04 refused pages

Tenant pages explain how to activate an unavailable module and offer a way home when access is denied. Concurrent page loads share a session refresh. [Record](./records/2026-12-14-refused-pages.md)

### 2026-10-22 — P6-24: English backend, refusal reasons, Indonesian emails

**Changed** — ([spec](./specs/P6-24-english-backend-reasons.md), ADR-037, ADR-040)
- About 300 backend string literals translated to English: API errors, validation messages, logs, and worker output. Content people read stays Indonesian and is marked in place (`// lang: id`): spreadsheets, the import template, payslip traces, ledger notes, and stored identifiers (ADR-040).
- `error.reason` (`ErrorReason` in `packages/contracts`) on every refusal in the `docs/UI-UX/04` flows, with parameters in `details`; listed in `docs/PLAN/15` §6 and documented in the OpenAPI error schema.
- Emails and the leave push are Indonesian again (ADR-034); `notification-language.test.ts` and `leave-push-language.test.ts` pin them.
- `backend-english.test.ts` guards the language using the TypeScript parser.
- The audit API returns `actor.kind` instead of made-up display names.

**Known gap** — until `PF-20` maps codes and reasons, pages that render a server message show English.

### 2026-10-22 — PS-08: HS256 removed

**Security** — ([spec](./specs/PS-08-end-hs256.md), ADR-038)
- Nothing signs or verifies with `JWT_SECRET` / `ADMIN_JWT_SECRET`; a token signed with either is refused even while the variable is set. Closes risk S1.
- `ops/docker-compose.yml` requires both EdDSA key pairs on the web container (it logs users in, ADR-032) and no longer reads the secrets; `.env.example` and `ops/.env.compose.example` follow.
- `/api/ready` reports `signing: asymmetric` or `unconfigured`.

### 2026-10-22 — Decisions: error reasons, HS256, Node 24

**Decided** — ADR-037 (`error.reason` in the error contract; unblocks P6-24, PF-20, PF-04), ADR-038 (HS256 verification ends; answers OQ-14), ADR-039 (Node 24 pinned through `engines` and `.nvmrc`; resolves PG-07).

### 2026-10-22 — P6-18.2 and a review of the 2026-10-21 work

**Added** — ([record](./records/2026-10-22-api-documentation.md))
- Every tenant-plane route has OpenAPI prose; `openapi-coverage.test.ts` passes. `PG-04` closed.

**Fixed** — ([record](./records/2026-10-21-security-headers.md), review section)
- The P6-12 CSP blocked the punch photo preview (`blob:`), allowed eval in production, and broke plain-HTTP LAN access through `upgrade-insecure-requests`. All three corrected; checked in Chromium against a production build.
- `docs/SECURITY/02` summary rows for §4, §8, §13, §18 corrected to match their sections.

### 2026-10-22 — P6-14: Superuser TOTP sealed; superuser logins audited

**Security** — ([record](./records/2026-10-22-superuser-totp.md), [spec](./specs/P6-14-superuser-totp-and-login-audit.md))
- `platform.superusers.totp_secret` is AES-256-GCM-sealed under `PLATFORM_ENCRYPTION_KEY`. Plaintext secrets still verify and are sealed on login or by `pnpm --filter @hrms/core platform:seal-totp` (runbook §8a). Closes risk F13.
- Every superuser login writes `superuser.login.succeeded` or `superuser.login.failed` (with reason) to `platform_audit_logs`; `superuser_id` became nullable for unknown-email failures.
- An unknown superuser email now pays the argon2 cost; it used to answer immediately, revealing which addresses exist.
- The key ring and cipher moved from `employee/pii.ts` to `packages/core/src/crypto/`, shared by both rings.

**Fixed**
- `ops/docker-compose.yml` gave the web and worker containers no PII keys, so a Compose deployment could not read or write an employee's NIK, NPWP or bank account. Both now require them; web also requires `PLATFORM_ENCRYPTION_KEY`.

### 2026-10-22 — P6-20: Lockout and login timing

**Security** — (ADR-036)
- Login timing was not equal, despite `SECURITY/02` §12 saying so: wrong password 40 ms, unknown email 26 ms, unknown tenant 20 ms (medians of nine). Every `INVALID_CREDENTIALS` refusal now returns no earlier than 250 ms after the attempt began.

**Tests**
- `apps/web/test/login-lockout.test.ts`: lockout through the real handler with a faked clock (8 failures → `423`, `Retry-After: 900`, right password refused while locked, unlocked after 15 minutes, counter cleared); timing medians within 15%. Fails with `MAX_FAILED_ATTEMPTS` raised and with the floor at 0.
- `apps/auth/test/service.test.ts` clears its Redis rate-limit buckets before running; a second run inside the window used to fail with 429.

**Found**
- `PG-07`: Node 26 rejects `--experimental-transform-types`; seed, worker, and auth service cannot start locally on it.

### 2026-10-22 — P4-08: Leave approval control tests

**Tests**
- `apps/web/test/leave-approval-controls.test.ts`: self-approval refused as manager, HR administrator, and `TENANT_OWNER`, with balance, status, and audit unchanged; a request addressed to a non-approver refused at creation; the named approver and an HR stand-in may decide. Each test fails with its check disabled.

**Fixed**
- The decision route answered a refused self-approval with 409; it is now 403, as the submit route already answered. The three leave routes share one `LeaveError` mapping (`apps/web/src/lib/leave-error.ts`), and a 403 now carries `PERMISSION_DENIED` instead of `CONFLICT`.

### 2026-10-22 — P6-15: Constant-time internal secret

**Security**
- `/internal/*` on the auth service compared `x-internal-secret` with `!==`. Both checks now go through `internalSecretValid` (`apps/auth/src/http.ts`), which hashes both values before `timingSafeEqual`, so a guess of any length neither throws nor reveals the secret's length.
- `apps/auth/test/service.test.ts`: wrong secrets of the same and of greater length return 404; a structural test holds `server.ts` to the helper (seen to fail before the change).

### 2026-10-22 — PF-02: Mobile navigation

**Added** — ([record](./records/2026-10-22-mobile-navigation.md))
- Below `md`: a bottom bar (Beranda, Absen, Presensi Saya, Cuti, Slip Gaji, Lainnya) and a drawer with the full menu tree, both from `bootstrap.menu`; the tenant name links home. Closes risk F6; release gate R1 met in Chromium.
- `apps/web/test/mobile-menu.test.ts` — reachability of every menu leaf, and a guard against a second menu list in `src/components` or `src/lib`.

### 2026-10-22 — P6-13: Permission ceiling

**Security** — ([record](./records/2026-10-22-permission-ceiling.md), ADR-035)
- Nobody but a `TENANT_OWNER` holder confers a permission they do not hold (role additions, GRANTs, lifting a DENY, invitations) or changes the owner's access. Refused `403 PERMISSION_CEILING`. Closes risk F12.
- `ErrorCode.PERMISSION_CEILING` added to `packages/contracts`.
- IAM routes share one `IamError` mapping; conflicts on the role and grant routes no longer surface as 404.
- `apps/web/test/permission-ceiling.test.ts` — 16 cases through the real handlers; 11 failed before the change.

### 2026-10-21 — PF-01: UI component audit

**Verified** — ([record](./records/2026-10-21-ui-components.md))
- The four shared components (`AppShell`, `TrendChart`, `TokenPasswordForm`, `ServiceWorker`) follow `docs/UI-UX/06`: props, Tailwind utilities, no inline styles, English API names, Indonesian display text only.
- No violations found; no further extraction warranted. No code change.
- `apps/web` typecheck passes; the only failing test is the pre-existing `openapi-coverage.test.ts` guard for P6-18.2.
- `TASKS/PROGRESS.md`: PF-01 → DONE.

### 2026-10-21 — P6-18.1: OpenAPI coverage test

**Added** — ([record](./records/2026-10-21-openapi-coverage-test.md))
- `apps/web/test/openapi-coverage.test.ts` — structural test that fails with 86 undocumented routes
- `TASKS/PROGRESS.md` and `TASKS/PHASE-6-COMMERCIALISATION-HARDENING.md` updated: P6-18.1 → DONE
- `docs/PLAN/22-RISK-REGISTER.md` F8 → Mitigated
- `MEMORY/records/2026-10-21-openapi-coverage-test.md` created

### 2026-10-21 — P6-12: Browser security headers

**Fixed** — ([record](./records/2026-10-21-security-headers.md))
- `apps/web/next.config.ts` now sets `Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Strict-Transport-Security` on every response.
- `apps/web/test/security-headers.test.ts` asserts the real config exports those headers.
- `TASKS/PROGRESS.md` and `docs/PLAN/22-RISK-REGISTER.md` updated: P6-12 → DONE, risk F5 → Mitigated.

### 2026-10-21 — P2-08: Audit unmasked PII reads

**Fixed** — ([record](./records/2026-10-21-pii-audit.md))
- `listEmployees` and `getEmployee` write an `employee.pii.unmasked` audit row
  (actor, tenant, employee ids, field names, IP, correlation id — no PII value)
  whenever unmasked NIK, NPWP, or bank account is returned.
- `packages/core/test/pii-audit.test.ts` regression test against real PostgreSQL.
- `docs/PLAN/17-SECURITY-BASELINE.md` §5 and §9; `docs/SECURITY/02` §8(e) marked Mitigated.
- `TASKS/PROGRESS.md` and `TASKS/PHASE-2-EMPLOYEES.md`: P2-08 → DONE.

### 2026-10-21 — P0-09: CI pipeline

**Fixed** — ([record](./records/2026-10-21-ci-pipeline.md))
- GitHub Actions workflow (`.github/workflows/ci.yml`) with four jobs: `verify`, `broker`, `audit`, `images`.
- `verify` runs `pnpm verify` against real PostgreSQL 18 and Redis 8 containers, with throwaway JWT and PII keys.
- `broker` runs the NATS broker suite against a NATS container with JetStream.
- `audit` runs `pnpm audit --audit-level high` and a secret scan with gitleaks (v8.21.1).
- `images` builds the three Docker images (`Dockerfile.web`, `Dockerfile.worker`, `Dockerfile.auth`) without pushing.
- Updated documentation: `docs/PLAN/16-TESTING-STRATEGY.md`, `docs/PLAN/17-SECURITY-BASELINE.md`, `docs/PLAN/22-RISK-REGISTER.md`.
- Updated `TASKS/PROGRESS.md` (P0-09 DONE, P1-18 TODO).

### 2026-09-14 — Open questions answered

**Decided** — ([record](./records/2026-09-14-open-question-answers.md))
- Backend English; frontend fully Indonesian and never showing server messages (ADR-030). New tasks `P6-24` (English backend messages with machine-readable reasons) and `PF-20` (Indonesian message catalogue).
- API documentation behind a platform superuser session and an Argon2id-hashed docs key; the tenant OpenAPI route to be removed (ADR-031). `P6-18.3` unblocked.
- Authorization stays in-process; SSO maybe later; no public API. The service split stops; the auth service and broker stay built and off (ADR-032).

- First-year capacity envelope: 3 tenants, up to 600 employees (ADR-033). The morning-peak load test drops to P3 and loses its question blocker; so does the 5,000-row import spike.

- Emails and push notifications in Indonesian — the one exception to an English backend (ADR-034); restored in `P6-24`.

**Asked**
- `OQ-15`: language of emails and push notifications — answered the same day.
- `OQ-05` rewritten in plainer terms, then answered the same day.

### 2026-09-13 — Documentation set

**Added** — ([record](./records/2026-09-13-documentation-set.md))
- `docs/README.md`, `docs/PLAN/15`–`23`, `docs/SECURITY/00`–`05`, `docs/UI-UX/00`–`14`.
- `TASKS/`: conventions, board (150 tasks, 77 delivered before the board existed), backlog with 14 open questions, 6 plan gaps, 14 deviations, 10 deferrals.
- `MEMORY/`: 29 reconstructed ADRs, templates, 5 records, 2 draft specs.
- `CLAUDE.md`, `AGENTS.md`.

**Found, not fixed** — see the record for all seventeen
- The client address is the first `X-Forwarded-For` entry, which the client controls; in the default topology no proxy sits in front of `web` at all. Office-network verification, `FALLBACK_ONLY`, per-address rate limits, and audit addresses can be forged (`P3-12`).
- Unmasked PII viewed in employee list or detail is not audited (`P2-08`).
- No permission ceiling for role and grant administrators (`P6-13`); superuser TOTP secrets in plaintext (`P6-14`); no security headers (`P6-12`).
- No mobile navigation (`PF-02`); no designed refused state (`PF-04`).

**Changed**
- `PLAN/` moved to `docs/PLAN/`; every reference updated ([record](./records/2026-09-13-docs-plan-move.md)).

**Other tools**
- `5d99226` translated further API error messages in `apps/web` to English ([record](./records/2026-09-13-concurrent-agent-commits.md)); the language question is open (`OQ-01`).

### 2026-09-01

**Added**
- A runner for migrations that cannot run in a transaction (`323fab8`).
- Month-over-month dashboard trends with the flagged-ratio threshold drawn on the chart (`abf7c76`).
- Prometheus metrics behind `METRICS_TOKEN`, never labelled by tenant (`0a6e696`).
- `GET /api/openapi.json` and `apps/web/src/lib/openapi.ts`, from another tool's commit (`a13cfca`).

**Changed**
- API error messages, notifications, and comments translated to English by another tool (`a13cfca`).

**Fixed**
- A duplicate brace from a concurrent edit broke the build; a test that matched translated prose now matches the variable name (`170a8b5`).
- `.kilo/` tool state removed from history's working set (`1068293`).

### 2026-08-31

**Added**
- Admin console for tenant and module management (`8354c2a`); a guard that every screen API call has an endpoint (`a12ae2e`).
- Web Push for leave decisions (`3151472`); tenant-configurable attendance policy (`bf8756e`); monthly attendance recap (`a52b997`).
- Point-in-time recovery with WAL archiving (`c8c0fe5`).
- Office networks per work site, making `FALLBACK_ONLY` real (`8fadeda`).
- PII key rotation: key ring, job, rehearsed procedure (`83976af`).
- `work_date` backfill job (`7919182`); SSE tested behind a real nginx (`caf74c1`).
- Service split stages 1–8 and the permission cache ([record](./records/2026-09-13-service-split-stages-1-7-summary.md)).

**Fixed**
- Leave: self-approval refused; approver overrides recorded (`2fbb7c1`); attachments required where the type demands (`44096b4`); `Employment.managerId` read, fixing the approver list (`ee85b7c`).
- `employee_documents` foreign key made tenant-aware after a cross-tenant insert succeeded (`61f2291`).

**Changed**
- Plan documents, runbook, README, and code comments translated to English (29 commits).

### 2026-08-28

**Added**
- Leave, payroll framework, documents, and subscriptions (`7a54377`); multi-scope dashboards (`258567f`); self-service registration and data portability (`481bb3d`).
- Health and readiness endpoints (`822d043`); structured logging, correlation, storage backup (`c15fc96`, `81649bf`).
- Monthly and anniversary accrual (`2ae1ce5`); schedule generation (`852896f`); document expiry reminders (`f3cabf4`); holiday management and joint-leave deduction (`51489f4`).
- Payroll calculation in the worker as committed batches (`fa47d92`).
- Tenant suspension; payroll paid status (`474a537`); IAM screens and audit read endpoint (`4a8cfaf`); `.xlsx` export for attendance, leave, payroll (`a3082c6`).
- A guard against menu paths and permission codes drifting (`fdfbf8c`).

**Fixed**
- Plaintext PII no longer stored in import staging (`b16a487`).
- Offline queue punches bound to their owner (`2ae1ce5`).
- Onboarding: tenant defaults seeded, bulk invite, uninitialised balances shown (`a682257`).

### 2026-08-18

**Added**
- Repository with Docker orchestration; platform, authentication, sessions, employee module, notifications, contracts, attendance, PWA, photo capture and retention, typed outbox consumers, manual punch (`49481e8` – `58e3483`).
- Tenant time zones for work-date calculation (`7c3f2d0`).
