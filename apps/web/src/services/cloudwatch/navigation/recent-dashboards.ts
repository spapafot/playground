import { useSyncExternalStore } from 'react';

/**
 * Recently visited dashboards for the side nav's "Favorites and recents". The console keeps them
 * per user; Playground keeps them in this browser's localStorage, newest first. Storage can be
 * missing, full or hold anything, so every read is defensive and the console works without it.
 */
export const RECENT_DASHBOARDS_KEY = 'playground.cloudwatch.recentDashboards';
export const MAX_RECENT_DASHBOARDS = 5;

const listeners = new Set<() => void>();
const NO_RECENTS: readonly string[] = [];
let snapshot: { raw: string | null; names: readonly string[] } = { raw: null, names: NO_RECENTS };

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(RECENT_DASHBOARDS_KEY);
  } catch {
    return null;
  }
}

function parseNames(raw: string | null): readonly string[] {
  if (!raw) return NO_RECENTS;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return NO_RECENTS;
    const names = parsed.filter((name): name is string => typeof name === 'string' && name !== '');
    return [...new Set(names)].slice(0, MAX_RECENT_DASHBOARDS);
  } catch {
    return NO_RECENTS;
  }
}

/** The same array while the stored text is unchanged, as useSyncExternalStore needs. */
function getRecents(): readonly string[] {
  const raw = readRaw();
  if (raw !== snapshot.raw) snapshot = { raw, names: parseNames(raw) };
  return snapshot.names;
}

function writeRecents(names: readonly string[]): void {
  try {
    window.localStorage.setItem(RECENT_DASHBOARDS_KEY, JSON.stringify(names));
  } catch {
    // Without storage the list stays empty; nothing else depends on it.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab visiting a dashboard
  const onStorage = (event: StorageEvent) => {
    if (event.key === RECENT_DASHBOARDS_KEY || event.key === null) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** Called when a dashboard page loads a dashboard: it moves to the top of the list. */
export function recordRecentDashboard(name: string): void {
  const names = getRecents();
  if (names[0] === name) return;
  writeRecents([name, ...names.filter((item) => item !== name)].slice(0, MAX_RECENT_DASHBOARDS));
}

/** A renamed dashboard keeps its place; a deleted one (newName null) leaves the list. */
export function replaceRecentDashboard(name: string, newName: string | null): void {
  const names = getRecents();
  if (!names.includes(name)) return;
  const renamed =
    newName === null
      ? names.filter((item) => item !== name)
      : names.map((item) => (item === name ? newName : item));
  writeRecents([...new Set(renamed)]);
}

export function useRecentDashboards(): readonly string[] {
  return useSyncExternalStore(subscribe, getRecents, () => NO_RECENTS);
}
