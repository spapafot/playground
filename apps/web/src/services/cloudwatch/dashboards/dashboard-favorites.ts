import { useCallback, useSyncExternalStore } from 'react';

import { replaceRecentDashboard } from '../navigation/recent-dashboards';

/**
 * Favorite dashboards. The console keeps them per user; Playground keeps them in this browser's
 * localStorage. Storage can be missing, full or hold anything, so every read is defensive and
 * the console works without it.
 */
export const FAVORITE_DASHBOARDS_KEY = 'playground.cloudwatch.favoriteDashboards';

const listeners = new Set<() => void>();
const NO_FAVORITES: readonly string[] = [];
let snapshot: { raw: string | null; names: readonly string[] } = {
  raw: null,
  names: NO_FAVORITES,
};

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(FAVORITE_DASHBOARDS_KEY);
  } catch {
    return null;
  }
}

function parseNames(raw: string | null): readonly string[] {
  if (!raw) return NO_FAVORITES;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return NO_FAVORITES;
    return [...new Set(parsed.filter((name): name is string => typeof name === 'string'))];
  } catch {
    return NO_FAVORITES;
  }
}

/** The same array while the stored text is unchanged, as useSyncExternalStore needs. */
function getFavorites(): readonly string[] {
  const raw = readRaw();
  if (raw !== snapshot.raw) snapshot = { raw, names: parseNames(raw) };
  return snapshot.names;
}

function writeFavorites(names: readonly string[]): void {
  try {
    window.localStorage.setItem(FAVORITE_DASHBOARDS_KEY, JSON.stringify(names));
  } catch {
    // Without storage the star does nothing; nothing else depends on it.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab changing the favorites
  const onStorage = (event: StorageEvent) => {
    if (event.key === FAVORITE_DASHBOARDS_KEY || event.key === null) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function toggleFavoriteDashboard(name: string): void {
  const names = getFavorites();
  writeFavorites(names.includes(name) ? names.filter((item) => item !== name) : [...names, name]);
}

/**
 * A renamed dashboard stays a favorite; a deleted one stops being one. The side nav's recently
 * visited dashboards follow the same renames and deletes.
 */
export function replaceFavoriteDashboard(name: string, newName: string | null): void {
  replaceRecentDashboard(name, newName);
  const names = getFavorites();
  if (!names.includes(name)) return;
  writeFavorites(
    newName === null
      ? names.filter((item) => item !== name)
      : names.map((item) => (item === name ? newName : item)),
  );
}

export interface FavoriteDashboards {
  /** Names in the order they were starred. */
  names: readonly string[];
  isFavorite: (name: string) => boolean;
  toggle: (name: string) => void;
}

export function useFavoriteDashboards(): FavoriteDashboards {
  const names = useSyncExternalStore(subscribe, getFavorites, () => NO_FAVORITES);
  const isFavorite = useCallback((name: string) => names.includes(name), [names]);
  return { names, isFavorite, toggle: toggleFavoriteDashboard };
}
