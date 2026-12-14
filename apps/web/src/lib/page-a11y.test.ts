import { describe, expect, it } from 'vitest';
import { getPageTitle, shouldFocusPageHeading } from './page-a11y.ts';

describe('getPageTitle', () => {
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
