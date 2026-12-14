# PF-20 Indonesian messages

Status WIP, 2026-12-14. References `UI-UX/13` §§1, 4–5, `UI-UX/11` §4, `UI-UX/14` U9, `PLAN/15` §6 and ADR-030.

`apps/web/src/lib/messages.ts` maps the 17 codes and 20 reasons in the contracts. Pages use local copy for refusals, attendance flags, validation, download failures and row errors. Only development browsers log the original error message. `PERMISSION_CEILING` uses known permission descriptions and omits unknown codes per DV-15. The owner case has separate guidance. PG-08 records missing structured details, including the PF-09 validation dependency.

The first run of `pnpm --filter @hrms/web test messages.test.ts` failed all three DoD tests. It reported `caught.message`, `json?.error?.message`, a missing `/src/lib/messages.ts` and the deliberate `Please try again` literal. Removed the probe and excluded server routes, CSS classes, array bindings and technical identifiers. A second run before implementation failed all four tests, including the added behavior test. The targeted suite then passed 4/4. The literal scan is a word list and cannot verify dynamic content.

Local checks: `pnpm --filter @hrms/web test` passed 122/122 tests in 17 files. `pnpm --filter @hrms/web typecheck` and ESLint on the changed frontend sources and tests exited 0. The machine used Node 26.10.0, outside the declared range. ESLint reported a boundaries configuration deprecation.

The ten `UI-UX/04` flows have not been checked by hand. U9 and R8 remain open. `pnpm verify` was not run.
