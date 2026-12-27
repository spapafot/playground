import { useSyncExternalStore } from 'react';

/** Up to this width Cloudscape's side navigation and help panel cover the page. */
export const NARROW_SCREEN_QUERY = '(max-width: 688px)';

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(NARROW_SCREEN_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** Whether the window is so narrow that panels cover the page, such as on a phone. */
export function useNarrowScreen(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(NARROW_SCREEN_QUERY).matches);
}
