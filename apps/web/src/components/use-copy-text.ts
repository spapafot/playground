import { useCallback } from 'react';

import { useNotifications } from '../shell/notifications';

/** Copies a value and confirms it in the flashbar, as "Copy ARN" does on the bucket list. */
export function useCopyText(): (label: string, text: string) => Promise<void> {
  const { notify } = useNotifications();
  return useCallback(
    async (label: string, text: string) => {
      const id = `copy-${label}`;
      try {
        await navigator.clipboard.writeText(text);
        notify({ id, type: 'success', content: `${label} copied: ${text}` });
      } catch {
        notify({ id, type: 'error', content: `Failed to copy the ${label}.` });
      }
    },
    [notify],
  );
}
