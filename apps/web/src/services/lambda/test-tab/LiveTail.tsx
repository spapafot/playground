import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import { useEffect, useState } from 'react';

import { request, type ApiError } from '../../../api/client';
import { functionApiPath } from '../lambda-api';
import type { SplitPanelDefinition } from '../../../shell/split-panel';

/** How often the tail asks for new events; the console's sessions update about every second. */
const POLL_INTERVAL_MS = 2000;
/** The newest events kept on screen; older ones scroll away as on the console. */
const MAX_SHOWN_EVENTS = 1000;

export interface TailedLogEvent {
  eventId: string;
  timestamp: string | null;
  logStreamName: string | null;
  message: string;
}

interface TailSession {
  startTime: number;
  filterPattern: string;
}

interface LogEventsResponse {
  logGroup: string;
  events: TailedLogEvent[];
}

function logEventsPath(functionName: string, cursor: number, filterPattern: string): string {
  const query = new URLSearchParams({ startTime: String(cursor), filterPattern });
  return `${functionApiPath(functionName)}/log-events?${query.toString()}`;
}

/**
 * Polls the function's log group from the moment the session started. A cursor at the newest
 * timestamp and the event IDs already shown keep each event to one row.
 */
function useTailedEvents(functionName: string, session: TailSession | null) {
  const [events, setEvents] = useState<TailedLogEvent[]>([]);
  const [logGroup, setLogGroup] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    if (!session) return undefined;
    const controller = new AbortController();
    const seen = new Set<string>();
    let cursor = session.startTime;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function poll(): Promise<void> {
      try {
        const body = await request<LogEventsResponse>(
          logEventsPath(functionName, cursor, session?.filterPattern ?? ''),
          { signal: controller.signal },
        );
        const fresh = body.events.filter((event) => !seen.has(event.eventId));
        fresh.forEach((event) => seen.add(event.eventId));
        const newest = body.events.at(-1)?.timestamp;
        if (newest) cursor = Date.parse(newest);
        setLogGroup(body.logGroup);
        setError(null);
        if (fresh.length > 0) {
          setEvents((current) => [...current, ...fresh].slice(-MAX_SHOWN_EVENTS));
        }
      } catch (pollError) {
        if (controller.signal.aborted) return;
        setError(pollError as ApiError);
      }
      if (!controller.signal.aborted) timer = setTimeout(() => void poll(), POLL_INTERVAL_MS);
    }

    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [functionName, session]);

  return { events, logGroup, error, clear: () => setEvents([]) };
}

function LiveTail({ functionName }: { functionName: string }) {
  const [filterText, setFilterText] = useState('');
  const [session, setSession] = useState<TailSession | null>(() => ({
    startTime: Date.now(),
    filterPattern: '',
  }));
  const tail = useTailedEvents(functionName, session);

  function start(): void {
    setSession({ startTime: Date.now(), filterPattern: filterText.trim() });
  }

  return (
    <SpaceBetween size="m">
      <SpaceBetween direction="horizontal" size="xs" alignItems="end">
        <FormField
          label="Filter pattern - optional"
          description="Only log events that match the pattern are shown. A new session starts with it."
        >
          <Input
            value={filterText}
            placeholder="e.g. ERROR"
            ariaLabel="Filter pattern"
            onChange={({ detail }) => setFilterText(detail.value)}
            onKeyDown={({ detail }) => {
              if (detail.key === 'Enter') start();
            }}
          />
        </FormField>
        <Button onClick={start}>Apply filter</Button>
      </SpaceBetween>
      {session ? (
        <StatusIndicator type="in-progress">
          {`Live Tail session started${tail.logGroup ? ` for ${tail.logGroup}` : ''}. New events appear every ${POLL_INTERVAL_MS / 1000} seconds.`}
        </StatusIndicator>
      ) : (
        <StatusIndicator type="stopped">Live Tail session stopped.</StatusIndicator>
      )}
      {tail.error && (
        <Alert type="error" header="The log events couldn't be loaded">
          {tail.error.message}
        </Alert>
      )}
      <Table
        variant="embedded"
        ariaLabels={{ tableLabel: 'Live Tail events' }}
        items={tail.events}
        trackBy="eventId"
        wrapLines
        columnDefinitions={[
          {
            id: 'timestamp',
            header: 'Timestamp',
            cell: (event) => event.timestamp ?? '-',
            width: 230,
          },
          {
            id: 'logStream',
            header: 'Log stream',
            cell: (event) => event.logStreamName ?? '-',
            width: 320,
          },
          {
            id: 'message',
            header: 'Message',
            cell: (event) => <Box variant="code">{event.message}</Box>,
          },
        ]}
        header={
          <SpaceBetween direction="horizontal" size="xs">
            {session ? (
              <Button onClick={() => setSession(null)}>Stop</Button>
            ) : (
              <Button variant="primary" onClick={start}>
                Start
              </Button>
            )}
            <Button disabled={tail.events.length === 0} onClick={tail.clear}>
              Clear
            </Button>
          </SpaceBetween>
        }
        empty={
          <Box textAlign="center" color="text-body-secondary" padding="s">
            {session
              ? 'Waiting for log events. Invoke the function to see its logs here.'
              : 'No log events. Start a session to see new log events.'}
          </Box>
        }
      />
    </SpaceBetween>
  );
}

/** The split panel the Test tab opens with "CloudWatch Logs Live Tail". */
export function liveTailPanel(functionName: string): SplitPanelDefinition {
  return {
    header: 'CloudWatch Logs Live Tail',
    ariaLabel: 'CloudWatch Logs Live Tail',
    content: <LiveTail functionName={functionName} />,
  };
}
