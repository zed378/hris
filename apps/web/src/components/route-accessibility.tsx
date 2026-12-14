'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { getPageTitle, shouldFocusPageHeading } from '@/lib/page-a11y.ts';

const PAGE_HEADING_SELECTOR = 'main h1';

function updatePageHeading(shouldFocus: boolean): boolean {
  const heading = document.querySelector<HTMLElement>(PAGE_HEADING_SELECTOR);
  const title = getPageTitle(heading?.dataset.pageTitle ?? heading?.textContent);
  if (!heading || !title) return false;

  if (document.title !== title) document.title = title;
  const active = document.activeElement;
  const editing = active instanceof HTMLInputElement || active instanceof HTMLSelectElement ||
    active instanceof HTMLTextAreaElement || (active instanceof HTMLElement && active.isContentEditable);
  if (shouldFocus && !editing) {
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
    const settle = () => {
      if (updatePageHeading(shouldFocus && !settled)) settled = true;
    };

    const observer = new MutationObserver(settle);
    observer.observe(document.head, { childList: true, characterData: true, subtree: true });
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
