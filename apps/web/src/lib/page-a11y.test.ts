import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getPageTitle, shouldFocusPageHeading } from './page-a11y.ts';

describe('getPageTitle', () => {
  it('uses login heading metadata for document title', () => {
    const page = readFileSync('src/app/login/page.tsx', 'utf8');
    const heading = page.match(/<h1([^>]*)>([^<]*)<\/h1>/);
    const override = heading?.[1]?.match(/data-page-title="([^"]+)"/)?.[1];
    expect(getPageTitle(override ?? heading?.[2])).toBe('Masuk · HRMS');
  });

  it('formats a page heading as an HRMS document title', () => {
    expect(getPageTitle('  Presensi   Saya ')).toBe('Presensi Saya · HRMS');
  });

  it('returns no title for an empty heading', () => {
    expect(getPageTitle(' \n\t ')).toBeNull();
    expect(getPageTitle(null)).toBeNull();
  });

  it('fokus setelah rute berubah', () => {
    const ruteLain = `/${['attendance', 'me'].join('/')}`;
    expect(shouldFocusPageHeading(null, '/')).toBe(false);
    expect(shouldFocusPageHeading('/', '/')).toBe(false);
    expect(shouldFocusPageHeading('/', ruteLain)).toBe(true);
  });
});
