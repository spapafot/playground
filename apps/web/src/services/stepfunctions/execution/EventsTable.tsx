import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { type ReactNode, useMemo } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { useEc2Collection } from '../../ec2/components/use-ec2-collection';
import { PAGINATION_LABELS } from '../pagination-labels';
import { formatElapsed, formatExactTime, millisecondsBetween } from '../stepfunctions-format';
import type { ExecutionEvent } from '../stepfunctions-types';
import { ResourceLink } from './ResourceLink';
import type { StateRun } from './state-runs';
import { taskResource, type TaskResource } from './task-resource';
import { useEventDetails } from './use-event-details';

const PAGE_SIZE = 50;
const GREY = 'grey';
/** Keep types and times in one line. A narrow page scrolls the table instead. */
const TYPE_COLUMN_MIN_WIDTH_PX = 230;
const RESOURCE_COLUMN_MIN_WIDTH_PX = 160;
const TIMESTAMP_COLUMN_MIN_WIDTH_PX = 320;

/** An event with the texts of its columns, which the filter looks through. */
interface EventRow {
  event: ExecutionEvent;
  id: number;
  type: string;
  step: string;
  resource: TaskResource | null;
  resourceText: string;
  startedAfterText: string;
}

/** Only results have a color, as in the console. */
function indicatorOf(type: string): Pick<StatusIndicatorProps, 'type' | 'colorOverride'> {
  if (/(?:Failed|TimedOut)$/.test(type)) return { type: 'error' };
  if (type.endsWith('Succeeded')) return { type: 'success' };
  if (/(?:Exited|Aborted)$/.test(type)) return { type: 'stopped', colorOverride: GREY };
  if (type === 'WaitStateEntered') return { type: 'pending', colorOverride: GREY };
  return { type: 'in-progress', colorOverride: GREY };
}

function toRow(event: ExecutionEvent, run: StateRun | undefined, start: string | null): EventRow {
  // The events of a call name it, but only the first one has the parameters with the resource
  const resource = 'resource' in event.details ? taskResource(run?.call ?? event.details) : null;
  return {
    event,
    id: event.id,
    type: event.type,
    step: run?.name ?? '',
    resource,
    resourceText: resource?.label ?? '',
    startedAfterText: formatElapsed(millisecondsBetween(start, event.timestamp)),
  };
}

const FILTERING_PROPERTIES = [
  { key: 'type', propertyLabel: 'Type', groupValuesLabel: 'Type values' },
  { key: 'step', propertyLabel: 'Step', groupValuesLabel: 'Step values' },
  { key: 'resourceText', propertyLabel: 'Resource', groupValuesLabel: 'Resource values' },
] satisfies Array<{ key: keyof EventRow; propertyLabel: string; groupValuesLabel: string }>;

const ID_COLUMN: TableProps.ColumnDefinition<EventRow> = {
  id: 'id',
  header: 'ID',
  cell: ({ id }) => id,
  sortingField: 'id',
  verticalAlign: 'top',
  isRowHeader: true,
  width: 90,
};

const COLUMNS: TableProps.ColumnDefinition<EventRow>[] = [
  ID_COLUMN,
  {
    id: 'type',
    header: 'Type',
    cell: ({ type }) => <StatusIndicator {...indicatorOf(type)}>{type}</StatusIndicator>,
    verticalAlign: 'top',
    minWidth: TYPE_COLUMN_MIN_WIDTH_PX,
  },
  { id: 'step', header: 'Step', cell: ({ step }) => step, verticalAlign: 'top' },
  {
    id: 'resource',
    header: 'Resource',
    cell: ({ resource }) => resource && <ResourceLink resource={resource} />,
    verticalAlign: 'top',
    minWidth: RESOURCE_COLUMN_MIN_WIDTH_PX,
  },
  {
    id: 'startedAfter',
    header: 'Started After',
    cell: ({ startedAfterText }) => startedAfterText,
    verticalAlign: 'top',
  },
  {
    id: 'timestamp',
    header: 'Timestamp',
    cell: ({ event }) => formatExactTime(event.timestamp),
    verticalAlign: 'top',
    minWidth: TIMESTAMP_COLUMN_MIN_WIDTH_PX,
  },
];

function rowKey({ id }: EventRow): string {
  return String(id);
}

interface EventsTableProps {
  events: readonly ExecutionEvent[];
  runByEventId: ReadonlyMap<number, StateRun>;
  /** The start of the execution. */
  start: string | null;
  isLoading: boolean;
  /** Whether the history has more events than these. */
  hasMore: boolean;
  /** Under the table, for example how to load more. */
  footer?: ReactNode;
}

export function EventsTable({
  events,
  runByEventId,
  start,
  isLoading,
  hasMore,
  footer,
}: EventsTableProps) {
  const rows = useMemo(
    () => events.map((event) => toRow(event, runByEventId.get(event.id), start)),
    [events, runByEventId, start],
  );
  const { items, collectionProps, propertyFilterProps, paginationProps } = useEc2Collection(rows, {
    filteringProperties: FILTERING_PROPERTIES,
    filteringPlaceholder: 'Filter events by properties or search by keyword',
    empty: <EmptyState title="No events" description="The execution has no events yet." />,
    trackBy: rowKey,
    pageSize: PAGE_SIZE,
    defaultSorting: { sortingColumn: ID_COLUMN },
  });
  const table = useEventDetails(items, COLUMNS, ({ event }) => event);
  return (
    <div className="sfn-events">
      <Table
        {...collectionProps}
        selectedItems={undefined}
        {...table}
        wrapLines
        loading={isLoading}
        loadingText="Loading events"
        ariaLabels={{ tableLabel: 'Events' }}
        header={
          <Header variant="h2" counter={`(${rows.length}${hasMore ? '+' : ''})`}>
            Events
          </Header>
        }
        filter={<PropertyFilter {...propertyFilterProps} />}
        pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
        footer={footer}
      />
    </div>
  );
}
