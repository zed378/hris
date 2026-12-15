# PF-08 and PF-09 · Announcements and field errors

15 December 2026. Implements UI-UX 10 A-5/A-6, 11 §2, 12 §§2–3 and 13 in the web client, including `/admin`. The attendance, leave and payroll `/me` pages belong to a separate change.

`Live` prepares a status or alert before inserting its text. Punch feedback covers the outcome and the pending count, including when the queue empties. Search and formula editing suppress announcements during typing.

`Field` preserves native controls and connects labels and validation text. `useFields` scopes repeated rows, keeps input on failure and focuses the first matching control in document order. The summary covers unmatched keys. Raw strings from flattened validation issues get local fallback text through `messages.ts`. Batch grid errors stay in the summary and row notes.

Before implementation both mapping tests failed with `TypeError: mapValidation is not a function`. The source test reported 72 page/component and violation combinations. No deliberate production breakage was needed.

The admin status action now uses an inline reason field instead of a browser prompt so a failed submission retains the reason. The monthly report has its own validation scope. Device import distinguishes preview progress from commit progress.

All 21 tests in `form-feedback.test.ts`, `messages.test.ts`, `refused-state.test.ts` and `page-a11y.test.ts` passed. The web typecheck, ESLint on 35 changed TypeScript files and `git diff --check` passed. ESLint printed a boundaries configuration deprecation warning.

No browser, development server, TalkBack or VoiceOver check ran. Verify actual speech, focus and queue transitions on a device before closing PF-08. The coordinator owns full verification and shared tracking files.
