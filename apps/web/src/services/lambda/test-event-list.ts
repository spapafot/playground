import type { ApiError } from '../../api/client';
import { useShareableTestEvents } from './test-tab/shareable-events-api';
import {
  SHAREABLE_KEY_PREFIX,
  useTestEvents,
  type SavedTestEvent,
  type TestEventActions,
  type TestEventStore,
} from './test-events';

export type TestEventSharing = 'private' | 'shareable';

export interface TestEventEntry extends SavedTestEvent {
  sharing: TestEventSharing;
  /** Unique across both kinds: a private and a shareable event can have the same name. */
  key: string;
}

export function testEventKey(sharing: TestEventSharing, name: string): string {
  return sharing === 'private' ? name : `${SHAREABLE_KEY_PREFIX}${name}`;
}

export interface TestEventList {
  /** Private events first, then shareable ones. */
  events: TestEventEntry[];
  selected: TestEventEntry | null;
  selectEvent: (key: string | null) => void;
  privateEvents: TestEventStore & TestEventActions;
  shareableError: ApiError | null;
}

/** The function's private and shareable test events, with the one the Code tab tests with. */
export function useTestEventList(functionName: string): TestEventList {
  const privateEvents = useTestEvents(functionName);
  const shareable = useShareableTestEvents(functionName);
  const toEntry =
    (sharing: TestEventSharing) =>
    (event: SavedTestEvent): TestEventEntry => ({
      ...event,
      sharing,
      key: testEventKey(sharing, event.name),
    });
  const events = [
    ...privateEvents.events.map(toEntry('private')),
    ...(shareable.data ?? []).map(toEntry('shareable')),
  ];
  return {
    events,
    selected: events.find((event) => event.key === privateEvents.selectedName) ?? null,
    selectEvent: privateEvents.selectEvent,
    privateEvents,
    shareableError: shareable.error,
  };
}
