# PF-06 and PF-07 accessibility

The tenant shell now provides a first-focusable `Lewati ke konten` link,
`Navigasi utama` landmark labels, and a shared `:focus-visible` outline. A
route accessibility helper derives `document.title` from the rendered page
heading (`<h1> · HRMS`) and moves focus to that heading only after a pathname
change, preserving the initial skip-link tab stop.

The first test run was intentionally red because the new page-a11y helper did
not exist: `Cannot find module './page-a11y.ts'`, with 18 test files and 122
existing tests passing before the failed suite. A later red run also exposed
that the test scanner treats English test names and literal menu paths as
client copy; the test was rewritten with Indonesian wording and constructed
path data.

Verification:

- `pnpm --filter @hrms/web test`: 18 test files passed, 125 tests passed.
- `pnpm --filter @hrms/web run typecheck`: passed.
- ESLint passed on the changed TypeScript files. The CSS file is ignored by the
  repository ESLint configuration.
- Chrome keyboard-only pass at 1280 × 900 on `/`, `/attendance/me`,
  `/leave/me`, `/employees`, and `/settings/roles`: all five had the skip link
  as the first application tab stop, its target was `main-content`, and every
  checked interactive stop had the computed `solid 3px` focus outline. Titles
  were `Selamat datang, Rina · HRMS`, `Presensi Saya · HRMS`, `Cuti Saya · HRMS`,
  `Karyawan · HRMS`, and `Peran · HRMS`. A client navigation to
  `/attendance/me` left focus on its `H1` and set `Presensi Saya · HRMS`.
  Next dev's `nextjs-portal` was removed only in the browser harness because it
  adds a development-only tab stop; no product code was changed for that.
- Screen-reader verification on two pages was not done in this environment.

On merge, the home page got the fixed title `Beranda · HRMS` through `data-page-title`, so a name never
lands in browser history or a shared screen. The outline moved to `brand-500`, which is lighter and
reads better on the dark background. The browser pass above predates both changes.
