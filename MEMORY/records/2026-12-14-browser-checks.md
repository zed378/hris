# PF-03 and PF-20 browser checks

## Chrome at 360 × 740

The 64 initial views covered 32 URLs for two roles. Each had
`scrollWidth = clientWidth = 360`. The checks covered 16 of 17 tables
with data. Checking `/admin` requires a platform account.

All ten flows in `docs/UI-UX/04` were tried against a real backend.
The HTTP 429 branch, photo upload, duplicate punch, refusal of self-approval
for leave and the corrected leave ledger labels remain unverified.

## Fixes

The same commit as this record corrected attendance consent and location guidance,
punch retry and refusal feedback, queue ownership, review outcomes,
role and leave ledger labels, and page title and focus handling.

The follow-up changes add Indonesian audit labels and code-valued filters
and set the login title to `Masuk · HRMS`. These changes were not checked
in Chrome.

## Open issue

A refresh token was replayed 200 ms after rotation. The server treated
the replay as reuse and revoked the token family, signing the user out.
