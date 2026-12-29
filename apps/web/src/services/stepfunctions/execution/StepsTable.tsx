import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import { EMPTY_VALUE } from '../../../config';
import { useEc2Collection } from '../../ec2/components/use-ec2-collection';
import { PAGINATION_LABELS } from '../pagination-labels';
import { ResourceLink } from './ResourceLink';
import type { StepRow } from './step-rows';
import { StepStatus } from './StepStatus';

import './execution.css';

const TITLE = 'Table view';
const PAGE_SIZE = 50;

function Timeline({ timeline }: Pick<StepRow, 'timeline'>) {
  if (!timeline) return EMPTY_VALUE;
  return (
    <div className="sfn-timeline" aria-hidden="true">
      <div
        className="sfn-timeline__bar"
        style={{ insetInlineStart: `${timeline.start}%`, width: `${timeline.width}%` }}
      />
    </div>
  );
}

const COLUMNS: TableProps.ColumnDefinition<StepRow>[] = [
  { id: 'name', header: 'Name', cell: ({ name }) => name, isRowHeader: true, minWidth: 140 },
  { id: 'type', header: 'Type', cell: ({ type }) => type },
  { id: 'status', header: 'Status', cell: ({ run }) => <StepStatus status={run.status} /> },
  {
    id: 'resource',
    header: 'Resource',
    cell: ({ resource }) => (resource ? <ResourceLink resource={resource} /> : EMPTY_VALUE),
  },
  { id: 'duration', header: 'Duration', cell: ({ durationText }) => durationText },
  { id: 'timeline', header: 'Timeline', cell: ({ timeline }) => <Timeline timeline={timeline} /> },
  { id: 'startedAfter', header: 'Started After', cell: ({ startedAfterText }) => startedAfterText },
];

const FILTERING_PROPERTIES = [
  { key: 'name', propertyLabel: 'Name', groupValuesLabel: 'Name values' },
  { key: 'type', propertyLabel: 'Type', groupValuesLabel: 'Type values' },
  { key: 'statusText', propertyLabel: 'Status', groupValuesLabel: 'Status values' },
  { key: 'resourceText', propertyLabel: 'Resource', groupValuesLabel: 'Resource values' },
] satisfies Array<{ key: keyof StepRow; propertyLabel: string; groupValuesLabel: string }>;

function rowKey({ id }: StepRow): string {
  return String(id);
}

interface StepsTableProps {
  rows: readonly StepRow[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  isLoading: boolean;
}

/** The states in the order in which they were entered. A loop or a Map has a row for each turn. */
export function StepsTable({ rows, selectedId, onSelect, isLoading }: StepsTableProps) {
  const { items, collectionProps, propertyFilterProps, paginationProps } = useEc2Collection(rows, {
    filteringProperties: FILTERING_PROPERTIES,
    filteringPlaceholder: 'Filter by properties or search by keyword',
    empty: <EmptyState title="No steps" description="The execution has not entered a state." />,
    trackBy: rowKey,
    pageSize: PAGE_SIZE,
  });
  return (
    <Table
      {...collectionProps}
      variant="embedded"
      items={items}
      columnDefinitions={COLUMNS}
      trackBy={rowKey}
      selectionType="single"
      selectedItems={rows.filter(({ id }) => id === selectedId)}
      onSelectionChange={({ detail }) => {
        const [selected] = detail.selectedItems;
        if (selected) onSelect(selected.id);
      }}
      onRowClick={({ detail }) => onSelect(detail.item.id)}
      contentDensity="compact"
      loading={isLoading}
      loadingText="Loading steps"
      ariaLabels={{
        selectionGroupLabel: 'Step selection',
        itemSelectionLabel: (_selection, { name, id }) => `Select ${name}, entered at event ${id}`,
        tableLabel: TITLE,
      }}
      header={<Header variant="h2">{TITLE}</Header>}
      filter={<PropertyFilter {...propertyFilterProps} />}
      pagination={
        paginationProps.pagesCount > 1 && (
          <Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />
        )
      }
    />
  );
}
