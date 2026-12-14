'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { getPageTitle, shouldFocusPageHeading } from '@/lib/page-a11y.ts';

const PAGE_HEADING_SELECTOR = 'main h1';

function updatePageHeading(shouldFocus: boolean): boolean {
  const heading = document.querySelector<HTMLElement>(PAGE_HEADING_SELECTOR);
  const title = getPageTitle(heading?.dataset.pageTitle ?? heading?.textContent);
  if (!heading || !title) return false;

  document.title = title;
  if (shouldFocus) {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
  return true;
}

export function RouteAccessibility() {
  const pathname = usePathname();
  const previousPathname = useRef<string | null>(null);

  useEffect(() => {
    const shouldFocus = shouldFocusPageHeading(previousPathname.current, pathname);
    previousPathname.current = pathname;
    let settled = false;
    const observer = new MutationObserver(() => {
      if (!settled && updatePageHeading(shouldFocus)) {
        settled = true;
        observer.disconnect();
      }
    });

    const settle = () => {
      if (!settled && updatePageHeading(shouldFocus)) {
        settled = true;
        observer.disconnect();
      }
    };

    observer.observe(document.body, { childList: true, characterData: true, subtree: true });
    const frameId = window.requestAnimationFrame(settle);

    return () => {
      settled = true;
      observer.disconnect();
      if (frameId !== undefined) window.cancelAnimationFrame(frameId);
    };
  }, [pathname]);

  return null;
}
