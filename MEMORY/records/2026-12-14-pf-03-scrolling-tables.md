# PF-03 — Tables at phone width

The source scan found 17 native tables on 15 pages. All now use `apps/web/src/components/data-table.tsx`, which puts the native table in an `overflow-x-auto` container (UI-UX/09 §4). All column headers have `scope="col"` (UI-UX/10 A-9). Device import issues, leave ledger entries and payslip lines gained screen-reader headers. Admin and user settings gained accessible action labels.

Before migration, `apps/web/test/data-table.test.ts` failed all three checks. The raw-table guard reported `expected [ …(17) ] to deeply equal []`, the header check found zero DataTable instances and the render check could not import the component. All three passed after migration. Web typecheck and ESLint on the changed TypeScript files passed.

Headless Chrome tested each of the 17 call sites in a 360 × 740 frame using the rendered component, application CSS, static ancestor classes and one deliberately wide cell. Each wrapper scrolled 40 px while document width stayed at 360 px. Full authenticated pages with all sibling content and the integrated shell still need a 360 px check. No shared service data was used.
