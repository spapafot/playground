import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import Popover from '@cloudscape-design/components/popover';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useEffect, useState } from 'react';

import { ActionLink } from '../../../components/ActionLink';
import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { matchCountText } from '../../../utils/match-count';
import { formatTime } from '../cloudformation-format';
import { useStackEvents, useStackResources } from '../cloudformation-queries';
import type { StackDetail, StackEvent, ValidationFailure } from '../cloudformation-types';
import { Pill } from '../components/Pill';
import { StackStatus } from '../components/StackStatus';
import { ValidationFailuresTable } from '../components/ValidationFailuresTable';
import { stackResourceHref } from '../resource-links';
import { findRootCause, validationFailuresOf } from '../root-cause';
import { type EventRow, shownEvents, toEventRows } from './event-rows';

const EVENT_COUNTS: readonly number[] = [50, 100, 200];
const DEFAULT_EVENT_COUNT = 50;
const VALIDATION_FAILED = 'VALIDATION_FAILED';

function statusElementId(eventId: string): string {
  return `cloudformation-event-${eventId}`;
}

interface RootCauseAlertProps {
  event: StackEvent;
  failures: readonly ValidationFailure[];
  onReview: () => void;
}

function RootCauseAlert({ event, failures, onReview }: RootCauseAlertProps) {
  return (
    <Alert type="error">
      <ExpandableSection
        headerText={`The resource ${event.logicalId} is in a ${event.status} state`}
        variant="inline"
      >
        {failures.length > 0 ? (
          <Box>
            {failures.length} validation failure(s) stopped this stack operation and must be
            resolved to continue. <ActionLink onClick={onReview}>Review the results</ActionLink> for
            details.
          </Box>
        ) : (
          <SpaceBetween size="xs">
            <Box>
              This {event.resourceType} resource is in a {event.status} state.
            </Box>
            <Box>{event.statusReason ?? 'CloudFormation gave no reason.'}</Box>
          </SpaceBetween>
        )}
      </ExpandableSection>
    </Alert>
  );
}

interface EventColumnsOptions {
  /** Where the resource of an event is in Playground, by its logical ID. */
  hrefs: ReadonlyMap<string, string>;
  rootCauseId: string | undefined;
  onReview: (event: StackEvent) => void;
}

function eventColumns({
  hrefs,
  rootCauseId,
  onReview,
}: EventColumnsOptions): TableProps.ColumnDefinition<EventRow>[] {
  return [
    {
      id: 'operationId',
      header: 'Operation ID',
      cell: ({ operationId }) => operationId,
      isRowHeader: true,
      width: 230,
      minWidth: 160,
    },
    {
      id: 'timestamp',
      header: 'Timestamp',
      cell: ({ event }) => formatTime(event?.timestamp),
      sortingField: 'timestamp',
      width: 210,
    },
    {
      id: 'logicalId',
      header: 'Logical ID',
      cell: ({ event }) => {
        if (!event?.logicalId) return EMPTY_VALUE;
        const href = hrefs.get(event.logicalId);
        return href ? <RouterLink href={href}>{event.logicalId}</RouterLink> : event.logicalId;
      },
      width: 180,
    },
    {
      id: 'status',
      header: 'Status',
      cell: ({ event }) =>
        event ? (
          <div id={statusElementId(event.id)} tabIndex={-1}>
            <StackStatus status={event.status} />
            {event.id === rootCauseId && (
              <div>
                <Pill tone="error">Likely root cause</Pill>
              </div>
            )}
          </div>
        ) : (
          EMPTY_VALUE
        ),
      width: 250,
    },
    {
      id: 'detailedStatus',
      header: 'Detailed status',
      cell: ({ event }) =>
        event?.detailedStatus === VALIDATION_FAILED ? (
          <Popover
            dismissButton={false}
            content={
              <>
                These issues have blocked your deployment.{' '}
                <ActionLink onClick={() => onReview(event)}>Review the errors</ActionLink> and
                update your template.
              </>
            }
          >
            <StackStatus status={event.detailedStatus} />
          </Popover>
        ) : (
          <StackStatus status={event?.detailedStatus ?? null} />
        ),
      width: 220,
    },
    {
      id: 'statusReason',
      header: 'Status reason',
      cell: ({ event }) => event?.statusReason ?? EMPTY_VALUE,
      width: 380,
    },
  ];
}

/** The pages of the resources. The events of the stack itself have its own name. */
function useResourceHrefs(stack: StackDetail): ReadonlyMap<string, string> {
  const { data: resources } = useStackResources(stack);
  return new Map(
    (resources ?? []).flatMap((resource) => {
      const href = stackResourceHref(resource);
      return href ? [[resource.logicalId, href] as const] : [];
    }),
  );
}

export function EventsTab({ stack }: { stack: StackDetail }) {
  const { data, error, isPending, isFetching, refetch } = useStackEvents(stack);
  const hrefs = useResourceHrefs(stack);
  const [searchText, setSearchText] = useState('');
  const [isAscending, setIsAscending] = useState(false);
  const [pageSize, setPageSize] = useState(DEFAULT_EVENT_COUNT);
  const [visibleCount, setVisibleCount] = useState(DEFAULT_EVENT_COUNT);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  /** The event whose validation results are open. */
  const [reviewed, setReviewed] = useState<StackEvent | null>(null);
  /** The event to bring into view once its row is there. */
  const [soughtId, setSoughtId] = useState<string | null>(null);

  const allEvents = data?.events ?? [];
  const events = shownEvents(allEvents);
  const found = shownEvents(events, searchText);
  const sorted = isAscending ? [...found].reverse() : found;
  const rows = toEventRows(sorted.slice(0, visibleCount));
  const rootCause = findRootCause(events);

  useEffect(() => {
    if (soughtId === null) return;
    const element = document.getElementById(statusElementId(soughtId));
    element?.scrollIntoView({ block: 'center' });
    element?.focus({ preventScroll: true });
    setSoughtId(null);
  }, [soughtId]);

  function showRootCause(cause: StackEvent): void {
    setSearchText('');
    setCollapsed(new Set());
    const newerCount = events.indexOf(cause);
    const position = isAscending ? events.length - newerCount : newerCount + 1;
    setVisibleCount(Math.max(visibleCount, position));
    setSoughtId(cause.id);
  }

  function toggleOperation({ item, expanded }: TableProps.ExpandableItemToggleDetail<EventRow>) {
    setCollapsed((current) => {
      const next = new Set(current);
      if (expanded) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
  }

  const columns = eventColumns({
    hrefs,
    rootCauseId: rootCause?.id,
    onReview: setReviewed,
  });
  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="events" onRetry={() => void refetch()} />
      )}
      {rootCause && (
        <RootCauseAlert
          event={rootCause}
          failures={validationFailuresOf(rootCause, allEvents)}
          onReview={() => setReviewed(rootCause)}
        />
      )}
      <Table
        items={rows}
        trackBy="id"
        columnDefinitions={columns}
        sortingColumn={columns.find(({ id }) => id === 'timestamp')}
        sortingDescending={!isAscending}
        onSortingChange={({ detail }) => setIsAscending(!detail.isDescending)}
        expandableRows={{
          getItemChildren: ({ children }) => children,
          isItemExpandable: ({ event }) => event === null,
          expandedItems: rows.filter(({ id }) => !collapsed.has(id)),
          onExpandableItemToggle: ({ detail }) => toggleOperation(detail),
        }}
        resizableColumns
        wrapLines
        enableKeyboardNavigation
        loading={isPending}
        loadingText="Loading events"
        ariaLabels={{
          tableLabel: 'Events',
          expandButtonLabel: ({ operationId }) => `Show the events of ${operationId}`,
          collapseButtonLabel: ({ operationId }) => `Hide the events of ${operationId}`,
        }}
        empty={
          error && !data ? (
            <EmptyState title="Could not load events" description="The message above says why." />
          ) : searchText ? (
            <EmptyState
              title="No matches"
              description="No events match the search."
              action={<Button onClick={() => setSearchText('')}>Clear filter</Button>}
            />
          ) : (
            <EmptyState title="No events" description="No events to display" />
          )
        }
        header={
          <Header
            variant="h2"
            counter={data && `(${events.length}${data.hasOlderEvents ? '+' : ''})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={!rootCause} onClick={() => rootCause && showRootCause(rootCause)}>
                  View root cause
                </Button>
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh events"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
              </SpaceBetween>
            }
          >
            Events
          </Header>
        }
        filter={
          <TextFilter
            filteringText={searchText}
            filteringPlaceholder="Search events"
            filteringAriaLabel="Search events"
            countText={matchCountText(found.length)}
            onChange={({ detail }) => setSearchText(detail.filteringText)}
          />
        }
        preferences={
          <TablePreferences
            pageSize={pageSize}
            pageSizeOptions={EVENT_COUNTS}
            resourceLabel="events"
            onPageSizeChange={(count) => {
              setPageSize(count);
              setVisibleCount(count);
            }}
          />
        }
        footer={
          found.length > visibleCount ? (
            <Box textAlign="center">
              <Button onClick={() => setVisibleCount(visibleCount + pageSize)}>
                {isAscending ? 'Show newer events' : 'Show older events'}
              </Button>
            </Box>
          ) : undefined
        }
      />
      {reviewed && (
        <Modal
          visible
          size="max"
          header="Validation results"
          closeAriaLabel="Close dialog"
          onDismiss={() => setReviewed(null)}
          footer={
            <Box float="right">
              <Button variant="primary" onClick={() => setReviewed(null)}>
                Close
              </Button>
            </Box>
          }
        >
          <ValidationFailuresTable failures={validationFailuresOf(reviewed, allEvents)} />
        </Modal>
      )}
    </SpaceBetween>
  );
}
