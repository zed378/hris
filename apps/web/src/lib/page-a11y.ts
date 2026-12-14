export function getPageTitle(headingText: string | null | undefined): string | null {
  const heading = headingText?.replace(/\s+/g, ' ').trim();
  return heading ? `${heading} · HRMS` : null;
}

export function shouldFocusPageHeading(previousPathname: string | null, pathname: string): boolean {
  return previousPathname !== null && previousPathname !== pathname;
}
