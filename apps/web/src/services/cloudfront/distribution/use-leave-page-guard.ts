import { useEffect } from 'react';

/** The link that a click follows in this window, to another page of Playground. */
function linkToOtherPage(event: MouseEvent): string | null {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return null;
  const link = event.target instanceof Element ? event.target.closest('a') : null;
  if (!link?.href || link.target === '_blank' || link.hasAttribute('download')) return null;
  const { origin, pathname, search } = new URL(link.href);
  const isOtherPage = origin === window.location.origin && pathname !== window.location.pathname;
  return isOtherPage ? pathname + search : null;
}

/**
 * Asks before a link to another page, a reload or the closed tab loses unsaved input. The router
 * can't hold a navigation, so the click is held before React sees it. As in the panels of WAF.
 */
export function useLeavePageGuard(
  isActive: boolean,
  onLinkToOtherPage: (href: string) => void,
): void {
  useEffect(() => {
    if (!isActive) return undefined;
    function holdLink(event: MouseEvent): void {
      const href = linkToOtherPage(event);
      if (!href) return;
      event.preventDefault();
      event.stopPropagation();
      onLinkToOtherPage(href);
    }
    const holdPage = (event: BeforeUnloadEvent) => event.preventDefault();
    document.addEventListener('click', holdLink, true);
    window.addEventListener('beforeunload', holdPage);
    return () => {
      document.removeEventListener('click', holdLink, true);
      window.removeEventListener('beforeunload', holdPage);
    };
  }, [isActive, onLinkToOtherPage]);
}
