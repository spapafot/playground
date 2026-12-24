import { useEffect, useRef } from 'react';

/**
 * Brings the alert at the top of a form into view, because the button that was pressed can be far
 * below. Only when submitId changes: an alert that comes back while the user edits stays put.
 */
export function useAlertFocus(submitId: unknown) {
  const alert = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Centered, because the top navigation covers the upper edge of the page
    alert.current?.scrollIntoView({ block: 'center' });
    alert.current?.focus({ preventScroll: true });
  }, [submitId]);
  return alert;
}
