import { useCallback, useSyncExternalStore } from 'react';

/**
 * Private test events. The console keeps them for the user who made them; Playground keeps them
 * in this browser's localStorage, per function. Storage can be missing or full (private
 * windows), so every access is guarded and the editor keeps working without it. Shareable
 * events live in EventBridge Schemas (see test-event-list.ts).
 */
export interface SavedTestEvent {
  name: string;
  /** JSON text as the user typed it. */
  event: string;
}

export interface TestEventStore {
  events: SavedTestEvent[];
  /**
   * The key of the event the Code tab's Test button uses (see testEventKey); null when none is
   * selected.
   */
  selectedName: string | null;
}

const STORAGE_PREFIX = 'playground.lambda.test-events.';
/** Marks the key of a shareable event; event names cannot hold a colon. */
export const SHAREABLE_KEY_PREFIX = 'shareable:';
/** The console's limit for private events per function. */
export const MAX_SAVED_TEST_EVENTS = 10;
export const MAX_TEST_EVENT_NAME_LENGTH = 25;
export const TEST_EVENT_NAME_PATTERN = /^[A-Za-z0-9._-]+$/;

const EMPTY_STORE: TestEventStore = { events: [], selectedName: null };
const listeners = new Set<() => void>();
const snapshots = new Map<string, TestEventStore>();

function storageKey(functionName: string): string {
  return `${STORAGE_PREFIX}${functionName}`;
}

function isSavedTestEvent(value: unknown): value is SavedTestEvent {
  return (
    typeof value === 'object' &&
    value !== null &&
    'name' in value &&
    typeof value.name === 'string' &&
    'event' in value &&
    typeof value.event === 'string'
  );
}

function readStore(functionName: string): TestEventStore {
  try {
    const raw = window.localStorage.getItem(storageKey(functionName));
    if (!raw) return EMPTY_STORE;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return EMPTY_STORE;
    const events =
      'events' in parsed && Array.isArray(parsed.events)
        ? parsed.events.filter(isSavedTestEvent)
        : [];
    const selectedName =
      'selectedName' in parsed && typeof parsed.selectedName === 'string'
        ? parsed.selectedName
        : null;
    return {
      events,
      selectedName:
        selectedName?.startsWith(SHAREABLE_KEY_PREFIX) ||
        events.some((item) => item.name === selectedName)
          ? selectedName
          : null,
    };
  } catch {
    return EMPTY_STORE;
  }
}

function writeStore(functionName: string, store: TestEventStore): void {
  snapshots.set(functionName, store);
  try {
    window.localStorage.setItem(storageKey(functionName), JSON.stringify(store));
  } catch {
    // Kept in memory for this page session when storage is unavailable
  }
  listeners.forEach((listener) => listener());
}

function getSnapshot(functionName: string): TestEventStore {
  const cached = snapshots.get(functionName);
  if (cached) return cached;
  const store = readStore(functionName);
  snapshots.set(functionName, store);
  return store;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Forgets the in-memory copies; tests call it between cases. */
export function resetTestEventCache(): void {
  snapshots.clear();
}

export interface TestEventActions {
  /** Adds the event or replaces the one with the same name, and selects it. */
  saveEvent: (event: SavedTestEvent) => void;
  deleteEvent: (name: string) => void;
  selectEvent: (name: string | null) => void;
}

export function useTestEvents(functionName: string): TestEventStore & TestEventActions {
  const store = useSyncExternalStore(subscribe, () => getSnapshot(functionName));

  const saveEvent = useCallback(
    (event: SavedTestEvent) => {
      const current = getSnapshot(functionName);
      const others = current.events.filter((item) => item.name !== event.name);
      writeStore(functionName, { events: [...others, event], selectedName: event.name });
    },
    [functionName],
  );

  const deleteEvent = useCallback(
    (name: string) => {
      const current = getSnapshot(functionName);
      writeStore(functionName, {
        events: current.events.filter((item) => item.name !== name),
        selectedName: current.selectedName === name ? null : current.selectedName,
      });
    },
    [functionName],
  );

  const selectEvent = useCallback(
    (name: string | null) => {
      writeStore(functionName, { ...getSnapshot(functionName), selectedName: name });
    },
    [functionName],
  );

  return { ...store, saveEvent, deleteEvent, selectEvent };
}

/** Returns an error text for an event name, or undefined when the name is valid. */
export function validateTestEventName(name: string): string | undefined {
  if (!name) return 'Enter an event name.';
  if (name.length > MAX_TEST_EVENT_NAME_LENGTH || !TEST_EVENT_NAME_PATTERN.test(name)) {
    return 'Maximum of 25 characters consisting of letters, numbers, dots, hyphens and underscores.';
  }
  return undefined;
}
