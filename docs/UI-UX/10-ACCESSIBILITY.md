# 10 — Accessibility

The accessibility target, what the frontend does today, and the gaps in priority order. Measured by searching `apps/web/src` on 2026-09-13. **No audit with a screen reader or an automated checker (axe, Lighthouse) has been run.**

---

## 1. Target

**WCAG 2.2 Level AA** for every tenant-plane page. The users include older HR staff, employees with low vision using large text, and people on small, bright-lit phone screens outdoors at a site gate. An inaccessible punch screen is an employee who cannot be paid correctly.

## 2. What Is Already Right

| Practice | Evidence |
|---|---|
| Document language set | `<html lang="id">` |
| Zoom never locked | No `maximum-scale` in the viewport; the reason is commented in `app/layout.tsx` |
| Form labels associated | 43 `<label>` elements wrap their inputs (implicit association) |
| Native controls | `<button>`, `<a>`, `<select>` (21), `<input type="date">` (12) — keyboard and screen-reader support for free; no clickable `div`s found |
| Chart has a text alternative | `TrendChart`: `role="img"`, `aria-label` summary, `<title>` per point, missing months named |
| Async feedback | `Live` mounts an empty status or alert before inserting the text. `Field` links validation errors to controls. |
| Colour is not the only signal | Flags, statuses, and trial state carry words |
| Dark mode | Follows the system preference |
| Destructive confirmations | Native `window.confirm` — accessible by default |

## 3. Gaps, in Priority Order

| # | Gap | Measure | WCAG | Fix |
|---|---|---|---|---|
| A-1 | **No mobile navigation** — keyboard and switch users on phones are stranded the same way everyone else is | `09` §2 | 2.4.5 Multiple Ways, 2.4.1 | `09` §3 |
| A-2 | **Resolved:** global `:focus-visible` styling now gives links, controls, and programmatically focusable elements a 3 px brand outline with offset | `globals.css` `:focus-visible` rule | 2.4.7, 2.4.11 | Keep the shared focus rule in place as new interactive elements are added |
| A-3 | **Resolved:** the route accessibility helper uses `data-page-title` on the `<h1>` when present, otherwise its text | The login heading reads `HRMS` and the document title is `Masuk · HRMS` | 2.4.2 Page Titled | Keep one descriptive `<h1>` on every page |
| A-4 | **Resolved:** after navigation, focus moves once to the page heading unless the user is already editing a field. Late metadata updates restore the title without moving focus. | `RouteAccessibility` observes the pathname, page content and document head | 2.4.3, 4.1.3 | Keep route changes covered by the shared helper |
| A-5 | `Live` uses `role="status"` for progress and success, including punch outcomes and queue changes, and `role="alert"` for errors. | `apps/web/test/form-feedback.test.ts` checks source patterns outside the three `/me` pages. | 4.1.3 Status Messages | Verify with TalkBack or VoiceOver, including an emptying queue. |
| A-6 | `Field` links a label and inline issue to each invalid control. `useFields` focuses the first match in document order. | The same source check covers native controls. Mapping tests cover unknown keys and local text. | 3.3.1, 3.3.3, 1.3.1 | Check the three `/me` pages separately. See `12-FORM-UX.md`. |
| A-7 | **Resolved:** the shell starts with a skip link past the sidebar and mobile navigation | `Lewati ke konten` is the first focusable shell element and targets `#main-content` | 2.4.1 Bypass Blocks | Keep the skip target on the application main landmark |
| A-8 | **Partially resolved:** the desktop and mobile primary navigation landmarks are labelled; sidebar group headings remain `<p>` | `<nav aria-label="Navigasi utama">` in the shell and mobile nav | 1.3.1 | Convert group headings to headings or `aria-labelledby` groups in a separate change |
| A-9 | Resolved in PF-03 | All 17 tables | 1.3.1 | `DataTable` callers supply `<th scope="col">` for every column header |
| A-10 | **Images:** 1 `alt` attribute in the codebase; attendance photos in the review queue need a text alternative ("Foto presensi Sari, 08.02") | 1 `alt` | 1.1.1 | `alt` on every `<img>` |
| A-11 | **Contrast unverified.** `text-slate-400` on white (hints, group headings) is likely below 4.5:1; `text-slate-500` on `slate-50` is borderline | Not measured | 1.4.3 | Measure; move small text to `slate-600` / dark `slate-300` |
| A-12 | **Touch targets** of secondary buttons (`px-3 py-1.5 text-sm`, ≈ 32 px tall) and table link actions are below 44 px on phones | — | 2.5.8 Target Size (24 px min AA) | Meets AA's 24 px; raise to 44 px on pocket pages |
| A-13 | **Timeouts:** a 15-minute access token refreshes silently, so no user-facing timeout exists — keep it that way | — | 2.2.1 | — |

## 4. Rules for New Work

1. Native elements first. A `div` with `onClick` is a defect.
2. Every input has a visible label — never a placeholder instead of a label.
3. Every page has one `<h1>` and a unique document title.
4. Every async outcome the user waits for is announced (`role="status"` or `role="alert"`).
5. Every interactive element shows focus with `focus-visible`.
6. Colour never carries meaning alone.
7. Every `<img>` has `alt` (empty `alt=""` only when decorative — and nothing here should be decorative).
8. Test each change with keyboard only, and at 200% browser zoom.

## 5. Verification

| Check | How | Cadence |
|---|---|---|
| Keyboard-only pass of touched pages | Tab through; every action reachable; focus always visible | Every UI change |
| Automated | axe DevTools or Lighthouse accessibility on touched pages | Every UI change — **not yet done once** |
| Screen reader | TalkBack on Android on the punch flow; NVDA or VoiceOver on one desk flow | Before Gate A pilots |
| Zoom | 200% at 1280 px; 360 px with large system font | Every UI change |
| Contrast | Measure A-11 once; add token rules | Once, then on palette change |
