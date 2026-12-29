import { useState } from 'react';

const STORAGE_KEY = 'playground.ssm.dataTypesAnnouncementDismissed';
const DISMISSED = 'true';

function readIsDismissed(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === DISMISSED;
  } catch {
    // The browser can block site data
    return false;
  }
}

/** The console keeps a dismissed announcement per user, Playground in this browser. */
export function useAnnouncementDismissal(): { isDismissed: boolean; dismiss: () => void } {
  const [isDismissed, setIsDismissed] = useState(readIsDismissed);
  return {
    isDismissed,
    dismiss: () => {
      setIsDismissed(true);
      try {
        window.localStorage.setItem(STORAGE_KEY, DISMISSED);
      } catch {
        // Then it comes back with the next visit
      }
    },
  };
}
