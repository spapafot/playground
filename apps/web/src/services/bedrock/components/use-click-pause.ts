import { useEffect, useState } from 'react';

/** As long as Windows waits for the second click of a double click. */
export const CLICK_PAUSE_MS = 500;

/**
 * For a button that keeps its place and gets a new meaning, such as Run that turns into Stop, or
 * Save when the next item takes the place of the saved one. Answers true for half a second after
 * `meaning` changed: take no click then, or the second half of a double click does what the user
 * has not seen.
 */
export function useClickPause(meaning: unknown): boolean {
  const [current, setCurrent] = useState({ meaning, isPaused: false });
  // Set while rendering, so that the button is never shown with its new meaning and no pause
  if (!Object.is(current.meaning, meaning)) setCurrent({ meaning, isPaused: true });

  useEffect(() => {
    if (!current.isPaused) return undefined;
    const timer = setTimeout(
      () => setCurrent({ meaning: current.meaning, isPaused: false }),
      CLICK_PAUSE_MS,
    );
    return () => clearTimeout(timer);
  }, [current]);

  return current.isPaused;
}
