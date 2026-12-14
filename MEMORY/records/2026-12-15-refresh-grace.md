# P1-21 — Ten-second grace after a refresh rotation

**Status:** Done (ADR-041). **Spec:** [P1-21](../specs/P1-21-refresh-grace.md).

## Problem

In a browser check on 2026-12-14 a refresh token was replayed 200 ms after its rotation. The server read it as theft, revoked the family, and the user landed on the sign-in page. P1-19 covered only requests that raced on the same row.

## Change

- `refresh()` in `packages/core/src/auth/login.ts`: a rotated token used again within 10 seconds gets the same `409 CONFLICT` as a concurrent loser. It yields no token, changes no cookie and revokes nothing. The audit row is `auth.token.replay_refused`.
- The age is that of the successor row, which the rotation itself creates. The application writes `created_at` and compares it, so one kind of clock is used; several application hosts must keep their clocks in step. A replay writes neither row.
- If the session has ended, the answer is `TOKEN_EXPIRED`, not a conflict.
- After 10 seconds nothing changed: the family is revoked and `auth.token.reuse_detected` is written.
- `refreshSession()` retries a conflict after 200, 600 and 1,500 ms. It used to retry once and at once, before the other tab's cookie could arrive.

## Verification

Tests run through the real handlers of `apps/web` and `apps/auth` against PostgreSQL. Before the change four of them failed, with `401` in place of `409`, and after logout with another code in place of `TOKEN_EXPIRED`. Two client tests failed as well.

Changed tests: `FR1` in `session-account.test.ts` ages its rows past the window before it expects revocation; the assertions are the same. `FR2 retries a conflict only once` is replaced by `refresh-session.test.ts`, which bounds the attempts at four.

Not verified: two real browser tabs.
