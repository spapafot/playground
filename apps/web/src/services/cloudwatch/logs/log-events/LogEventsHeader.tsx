import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useCopyText } from '../../../../components/use-copy-text';
import { useFollowLink } from '../../../../components/RouterLink';
import { downloadTextFile, toFileName } from '../logs-export';
import type { TimeZoneMode } from '../logs-format';
import type { FilteredLogEvent, LogEvent } from '../logs-types';
import { exportEvents } from './log-events-export';

const FILTER_PATTERNS_URL =
  'https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/FilterAndPatternSyntax.html';
const DOWNLOAD_CSV_ACTION = 'download-csv';
const DOWNLOAD_ASCII_ACTION = 'download-ascii';
const COPY_ASCII_ACTION = 'copy-ascii';

interface LogEventsHeaderProps {
  isRefreshing: boolean;
  onRefresh: () => void;
  /** The loaded events, which the Actions menu downloads or copies. */
  events: ReadonlyArray<LogEvent | FilteredLogEvent>;
  timeZone: TimeZoneMode;
  /** The stream or group name the download files are named after. */
  exportName: string;
  startTailingHref: string;
  /** Null until a filter pattern is applied; the console disables the button then. */
  createMetricFilterHref: string | null;
}

/** "Log events" with the console's description and its actions. */
export function LogEventsHeader({
  isRefreshing,
  onRefresh,
  events,
  timeZone,
  exportName,
  startTailingHref,
  createMetricFilterHref,
}: LogEventsHeaderProps) {
  const followLink = useFollowLink();
  const copyText = useCopyText();
  const hasEvents = events.length > 0;

  function runAction(actionId: string): void {
    if (actionId === DOWNLOAD_CSV_ACTION) {
      downloadTextFile(
        toFileName(exportName, 'csv'),
        exportEvents(events, 'csv', timeZone),
        'text/csv',
      );
    }
    if (actionId === DOWNLOAD_ASCII_ACTION) {
      downloadTextFile(
        toFileName(exportName, 'txt'),
        exportEvents(events, 'ascii', timeZone),
        'text/plain',
      );
    }
    if (actionId === COPY_ASCII_ACTION) {
      void copyText('Search results', exportEvents(events, 'ascii', timeZone));
    }
  }

  return (
    <Header
      variant="h1"
      description={
        <>
          You can use the filter bar below to search for and match terms, phrases, or values in your
          log events.{' '}
          <Link external href={FILTER_PATTERNS_URL}>
            Learn more about filter patterns
          </Link>
        </>
      }
      actions={
        <SpaceBetween direction="horizontal" size="xs">
          <Button
            iconName="refresh"
            ariaLabel="Refresh"
            loading={isRefreshing}
            onClick={onRefresh}
          />
          <ButtonDropdown
            items={[
              {
                id: DOWNLOAD_CSV_ACTION,
                text: 'Download search results (CSV)',
                disabled: !hasEvents,
              },
              {
                id: DOWNLOAD_ASCII_ACTION,
                text: 'Download search results (ASCII)',
                disabled: !hasEvents,
              },
              { id: COPY_ASCII_ACTION, text: 'Copy search results (ASCII)', disabled: !hasEvents },
            ]}
            onItemClick={({ detail }) => runAction(detail.id)}
          >
            Actions
          </ButtonDropdown>
          <Button href={startTailingHref} onFollow={followLink}>
            Start tailing
          </Button>
          <Button
            disabled={createMetricFilterHref === null}
            disabledReason="Enter a filter pattern and press Enter to create a metric filter from it."
            href={createMetricFilterHref ?? undefined}
            onFollow={followLink}
          >
            Create metric filter
          </Button>
        </SpaceBetween>
      }
    >
      Log events
    </Header>
  );
}
