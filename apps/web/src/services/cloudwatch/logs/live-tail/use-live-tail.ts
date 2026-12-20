import { useCallback, useEffect, useRef, useState } from 'react';

import type { ApiError } from '../../../../api/client';
import { logsApi } from '../logs-api';
import {
  appendNewEvents,
  LIVE_TAIL_PAGE_SIZE,
  LIVE_TAIL_POLL_INTERVAL_MS,
  type LiveTailEvent,
  type LiveTailFilters,
  nextCursor,
  SESSION_START_SLACK_MS,
} from './live-tail-model';

export type LiveTailStatus = 'idle' | 'running' | 'paused' | 'stopped';

/** Pages read per log group in one poll; a busy group catches up over the next polls. */
const MAX_PAGES_PER_POLL = 5;

interface Session {
  id: number;
  filters: LiveTailFilters;
  /** Per log group: the startTime of its next FilterLogEvents call. */
  cursors: Map<string, number>;
  seenIds: Set<string>;
}

async function readNewEvents(session: Session, logGroupName: string): Promise<LiveTailEvent[]> {
  const startTime = session.cursors.get(logGroupName) ?? Date.now();
  const events: LiveTailEvent[] = [];
  let nextToken: string | undefined;
  for (let page = 0; page < MAX_PAGES_PER_POLL; page += 1) {
    const response = await logsApi.filterLogEvents(logGroupName, {
      startTime,
      filterPattern: session.filters.filterPattern || undefined,
      logStreamNames:
        session.filters.logStreamNames.length > 0 ? session.filters.logStreamNames : undefined,
      nextToken,
      limit: LIVE_TAIL_PAGE_SIZE,
    });
    events.push(...response.events.map((event) => ({ ...event, logGroupName })));
    nextToken = response.nextToken ?? undefined;
    // The emulator answers a token with the last page too; an empty page ends the read
    if (!nextToken || response.events.length === 0) break;
  }
  session.cursors.set(logGroupName, nextCursor(startTime, events));
  return events;
}

/**
 * Live tail on polling: StartLiveTail in the emulator sends no events, so FilterLogEvents is
 * read every two seconds from the session's start, and events are shown once each.
 */
export function useLiveTail() {
  const [status, setStatus] = useState<LiveTailStatus>('idle');
  const [events, setEvents] = useState<LiveTailEvent[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const sessionCounter = useRef(0);

  const poll = useCallback(async (session: Session) => {
    try {
      const received = await Promise.all(
        session.filters.logGroupNames.map((name) => readNewEvents(session, name)),
      );
      if (sessionRef.current?.id !== session.id) return;
      setEvents((current) => appendNewEvents(current, received.flat(), session.seenIds));
    } catch (pollError) {
      if (sessionRef.current?.id !== session.id) return;
      setError(pollError as ApiError);
      setStatus('stopped');
    }
  }, []);

  useEffect(() => {
    const session = sessionRef.current;
    if (status !== 'running' || !session) return undefined;
    let isActive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const loop = async () => {
      await poll(session);
      if (isActive) timer = setTimeout(() => void loop(), LIVE_TAIL_POLL_INTERVAL_MS);
    };
    void loop();
    return () => {
      isActive = false;
      clearTimeout(timer);
    };
  }, [status, poll]);

  function start(filters: LiveTailFilters): void {
    const now = Date.now();
    sessionCounter.current += 1;
    sessionRef.current = {
      id: sessionCounter.current,
      filters,
      cursors: new Map(filters.logGroupNames.map((name) => [name, now - SESSION_START_SLACK_MS])),
      seenIds: new Set(),
    };
    setEvents([]);
    setError(null);
    setStartedAt(now);
    setStatus('running');
  }

  function stop(): void {
    sessionRef.current = null;
    setStatus('stopped');
  }

  return {
    status,
    events,
    error,
    startedAt,
    start,
    stop,
    pause: () => setStatus('paused'),
    resume: () => setStatus('running'),
    clear: () => setEvents([]),
  };
}
