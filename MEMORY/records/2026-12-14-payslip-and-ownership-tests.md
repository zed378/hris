# Payslip and dynamic ownership coverage

## Scope

P5-16 and P6-19 were covered with real PostgreSQL rows, signed tenant tokens, and the real web route handlers.

## Changes

- Added `apps/web/test/payslip-isolation.test.ts`.
  - An employee lists and opens only their own payslip.
  - A token from tenant B cannot read tenant A payslips.
  - `payroll.payslip.read.all` reads tenant A payslips while RLS excludes tenant B.
- Added `apps/web/test/ownership-route-coverage.test.ts`.
  - Enumerates dynamic routes whose manifest permission ends in `.own` or `.team`.
  - Requires each route to have a gateway refusal case or a one-line allowlist justification.
  - Exercises refusal for employee documents, attendance photos, leave attachments, and leave cancellation when the resource belongs to a second employee.
- Updated `docs/SECURITY/02-ATTACK-SURFACE-AND-SCENARIOS.md`, `docs/SECURITY/05-VERIFICATION-AND-REDTEAM-PLAN.md`, and `docs/PLAN/13-Implementation-Status.md` to reflect the new evidence.

## Deliberate failure evidence

- Removing the payslip detail ownership filter made the colleague access assertion receive `200` instead of `403`.
- Removing the document route from the ownership coverage registry made the structural test report `GET /api/documents/[docId]` as missing.
- Both temporary mutations were restored before final verification.

## Verification

- `test/payslip-isolation.test.ts`: 3 passed.
- `test/ownership-route-coverage.test.ts`: 5 passed.
- `pnpm typecheck` in `apps/web`: passed.
- ESLint on both new test files: passed.
- Full `@hrms/web` test suite: 19 files and 130 tests passed.
