# PF-18 — Employee pocket pages

The daily attendance and payslip tables use one set of rows. Below `sm`, CSS stacks the cells and the daily column headings remain available to assistive technology. The matching visual labels are hidden from the accessibility tree. Punch evidence retains pending, approved and rejected HR reviews. Leave requests and payslip summaries stack on phones. The existing shell supplies 16 px phone padding. The leave form has dates, selects, a reason and a file picker. No numeric field needs `inputMode`.

Loading and success messages use `status`, errors use `alert`, and failed list loads no longer show an empty result. The shared shell's own loading message is outside this change.

## Verification

- Before implementation Vitest reported `test/pocket-pages.test.ts (5 tests | 5 failed)`. The table checks were adjusted to parse the `>` in the Tailwind selector. A sixth check covers daily labels and HR decisions. All six and the three existing DataTable checks passed. These are source checks, not screen reader tests.
- Web typecheck and ESLint on the four changed TypeScript files passed. ESLint reported the existing boundaries deprecation. The coordinator runs the full suite.
- Reviewed 12 headless Chrome screenshots with a temporary employee tenant, including a pending leave request, three review states and an expanded payslip. Both themes measured 360/360 at 360 × 740 and 1280/1280 at 1280 × 800 for scroll/client width. Daily and payslip rows computed to grid on phones and table-row on desktop. Leave controls were 44 px tall. The phone submit button was 294 px wide and the payslip button was 326 × 112 px.
- The first login navigation timed out during compilation. Retried with the same random tenant ID after cleanup. Stopped the test processes and removed fixture data except append-only audit logs. Restored `next-env.d.ts` and removed generated instructions and temporary files.
