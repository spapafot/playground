import { useEffect, useState } from 'react';

/** "Last updated" ages change by the minute, so a 30 second tick keeps them close enough. */
const TICK_MS = 30_000;

/** The current time, refreshed every tick, for texts such as "Updated 2 minutes ago". */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}
