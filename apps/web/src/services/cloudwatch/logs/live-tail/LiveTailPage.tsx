import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import {
  FILTER_PATTERN_SEARCH_PARAM,
  LOG_GROUP_SEARCH_PARAM,
  LOG_STREAM_SEARCH_PARAM,
} from '../../cloudwatch-paths';
import { formatEventTimestamp, type TimeZoneMode } from '../logs-format';
import {
  LIVE_TAIL_POLL_INTERVAL_MS,
  parseHighlightTerms,
  validateLiveTailFilters,
  type LiveTailFilters,
} from './live-tail-model';
import { LiveTailEventsTable } from './LiveTailEventsTable';
import { LiveTailFilterPanel } from './LiveTailFilterPanel';
import { type LiveTailStatus, useLiveTail } from './use-live-tail';

import '../logs.css';
import '../log-events/log-events.css';
import './live-tail.css';

const MS_PER_SECOND = 1000;
const TIME_ZONE_OPTIONS: SelectProps.Option[] = [
  { value: 'utc', label: 'UTC timezone' },
  { value: 'local', label: 'Local timezone' },
];

function filtersFromAddress(searchParams: URLSearchParams): LiveTailFilters {
  const logGroupNames = searchParams.getAll(LOG_GROUP_SEARCH_PARAM);
  return {
    logGroupNames,
    logStreamNames: logGroupNames.length === 1 ? searchParams.getAll(LOG_STREAM_SEARCH_PARAM) : [],
    filterPattern: searchParams.get(FILTER_PATTERN_SEARCH_PARAM) ?? '',
  };
}

function SessionStatus({
  status,
  startedAt,
  timeZone,
}: {
  status: LiveTailStatus;
  startedAt: number | null;
  timeZone: TimeZoneMode;
}) {
  const since = startedAt
    ? ` since ${formatEventTimestamp(new Date(startedAt).toISOString(), timeZone)}`
    : '';
  if (status === 'running') {
    return <StatusIndicator type="in-progress">Tailing{since}</StatusIndicator>;
  }
  if (status === 'paused') return <StatusIndicator type="stopped">Paused</StatusIndicator>;
  if (status === 'stopped') return <StatusIndicator type="stopped">Stopped</StatusIndicator>;
  return <StatusIndicator type="pending">Not started</StatusIndicator>;
}

/**
 * Live tail (built without a capture): log events of up to 10 log groups as they arrive.
 * "Start tailing" opens it with the log group, streams and pattern set, and it starts at once.
 */
export function LiveTailPage() {
  const [searchParams] = useSearchParams();
  const [filters, setFilters] = useState<LiveTailFilters>(() => filtersFromAddress(searchParams));
  const [highlightText, setHighlightText] = useState('');
  const [logGroupError, setLogGroupError] = useState<string | null>(null);
  const [timeZone, setTimeZone] = useState<TimeZoneMode>('utc');
  const liveTail = useLiveTail();
  const startedFromAddress = useRef(false);
  const isActive = liveTail.status === 'running' || liveTail.status === 'paused';

  function start(): void {
    const error = validateLiveTailFilters(filters);
    setLogGroupError(error);
    if (!error) liveTail.start(filters);
  }

  useEffect(() => {
    if (startedFromAddress.current) return;
    startedFromAddress.current = true;
    if (filters.logGroupNames.length > 0 && !validateLiveTailFilters(filters)) {
      liveTail.start(filters);
    }
  }, [filters, liveTail]);

  const sessionActions = (
    <SpaceBetween direction="horizontal" size="xs">
      <Button onClick={liveTail.clear} disabled={liveTail.events.length === 0}>
        Clear
      </Button>
      {liveTail.status === 'running' && <Button onClick={liveTail.pause}>Pause</Button>}
      {liveTail.status === 'paused' && <Button onClick={liveTail.resume}>Resume</Button>}
      {isActive ? (
        <Button onClick={liveTail.stop}>Stop</Button>
      ) : (
        <Button variant="primary" onClick={start}>
          Start
        </Button>
      )}
    </SpaceBetween>
  );

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={`Shows the log events of the chosen log groups as they arrive. Playground checks for new events every ${
            LIVE_TAIL_POLL_INTERVAL_MS / MS_PER_SECOND
          } seconds.`}
          actions={
            <Select
              ariaLabel="Time zone"
              selectedOption={TIME_ZONE_OPTIONS.find((option) => option.value === timeZone) ?? null}
              options={TIME_ZONE_OPTIONS}
              onChange={({ detail }) => setTimeZone(detail.selectedOption.value as TimeZoneMode)}
            />
          }
        >
          Live tail
        </Header>
      }
    >
      <SpaceBetween size="l">
        <LiveTailFilterPanel
          filters={filters}
          onChange={setFilters}
          highlightText={highlightText}
          onHighlightTextChange={setHighlightText}
          isLocked={isActive}
          logGroupError={logGroupError}
          actions={sessionActions}
        />
        {liveTail.error && (
          <Alert type="error" header="Live tail stopped">
            {liveTail.error.message}
          </Alert>
        )}
        <LiveTailEventsTable
          events={liveTail.events}
          highlightTerms={parseHighlightTerms(highlightText)}
          timeZone={timeZone}
          status={
            <SessionStatus
              status={liveTail.status}
              startedAt={liveTail.startedAt}
              timeZone={timeZone}
            />
          }
          emptyDescription={
            isActive
              ? 'Waiting for new log events.'
              : 'Choose log groups and start a session to see their events as they arrive.'
          }
        />
      </SpaceBetween>
    </ContentLayout>
  );
}
