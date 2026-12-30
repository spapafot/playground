import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useMemo, useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { useEc2Collection } from '../../ec2/components/use-ec2-collection';
import { type RecordRow, textOrDash, toRecordRows } from '../records/record-rows';
import '../records/records-table.css';
import type { ChangeBatch, HostedZoneDetail } from '../route53-types';
import { useChangeBatches, useRecordChanges } from '../zone-features-queries';

const TITLE = 'Change history';

/** "arn:aws:iam::000000000000:user/emulator" is shown as "user/emulator". */
function userName(arn: string | null): string {
  return arn?.split(':').slice(5).join(':') || arn || EMPTY_VALUE;
}

interface ChangeBatchRow extends ChangeBatch {
  user: string;
  commentText: string;
}

const FILTERING_PROPERTIES = [
  { key: 'operation', propertyLabel: 'Operation', groupValuesLabel: 'Operations' },
  { key: 'user', propertyLabel: 'Changed by', groupValuesLabel: 'Changed by values' },
  { key: 'commentText', propertyLabel: 'Comment', groupValuesLabel: 'Comments' },
  { key: 'changeId', propertyLabel: 'Change ID', groupValuesLabel: 'Change IDs' },
  { key: 'requestId', propertyLabel: 'Request ID', groupValuesLabel: 'Request IDs' },
];
const DATE_COLUMN: TableProps.ColumnDefinition<ChangeBatchRow> = {
  id: 'date',
  header: 'Date',
  cell: (batch) => formatDateTime(batch.submittedAt),
  sortingField: 'submittedAt',
  isRowHeader: true,
};
const COLUMNS: TableProps.ColumnDefinition<ChangeBatchRow>[] = [
  DATE_COLUMN,
  {
    id: 'operation',
    header: 'Operation',
    cell: (batch) => batch.operation,
    sortingField: 'operation',
  },
  {
    id: 'count',
    header: 'Record changes',
    cell: (batch) => batch.changeCount,
    sortingField: 'changeCount',
  },
  { id: 'user', header: 'Changed by', cell: (batch) => batch.user, sortingField: 'user' },
  { id: 'comment', header: 'Comment', cell: (batch) => batch.commentText || EMPTY_VALUE },
  { id: 'changeId', header: 'Change ID', cell: (batch) => batch.changeId },
  { id: 'requestId', header: 'Request ID', cell: (batch) => batch.requestId ?? EMPTY_VALUE },
];

interface ChangedRecordRow {
  key: string;
  action: string;
  row: RecordRow;
}

/** The records of one change, in the order that they were sent in. */
function RecordChangesTable({ zoneId, batch }: { zoneId: string; batch: ChangeBatch }) {
  const { data, error, isPending, refetch } = useRecordChanges(zoneId, true);
  const changes = (data ?? []).filter(({ changeId }) => changeId === batch.changeId);
  const rows = toRecordRows(
    changes.map(({ record }) => record),
    undefined,
  );
  // One record can be deleted and created in the same change
  const items: ChangedRecordRow[] = changes.flatMap(({ action }, index) => {
    const row = rows[index];
    return row ? [{ key: `${index} ${row.key}`, action, row }] : [];
  });
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="record changes"
        onRetry={() => void refetch()}
      />
    );
  }
  return (
    <Table
      items={items}
      trackBy="key"
      loading={isPending}
      loadingText="Loading record changes"
      ariaLabels={{ tableLabel: `Record changes of ${batch.changeId}` }}
      header={
        <Header variant="h2" counter={`(${items.length})`}>
          Record changes of {batch.changeId}
        </Header>
      }
      empty={
        <EmptyState
          title="No record changes"
          description="This operation did not change a record."
        />
      }
      columnDefinitions={[
        { id: 'action', header: 'Action', cell: ({ action }) => action },
        { id: 'name', header: 'Record name', cell: ({ row }) => row.name, isRowHeader: true },
        { id: 'type', header: 'Type', cell: ({ row }) => row.type },
        { id: 'policy', header: 'Routing policy', cell: ({ row }) => row.policy },
        {
          id: 'differentiator',
          header: 'Differentiator',
          cell: ({ row }) => textOrDash(row.differentiator),
        },
        {
          id: 'target',
          header: 'Value/Route traffic to',
          cell: ({ row }) => <div className="pg-r53-record-value">{textOrDash(row.target)}</div>,
        },
        { id: 'ttl', header: 'TTL (seconds)', cell: ({ row }) => textOrDash(row.ttl) },
        { id: 'recordId', header: 'Record ID', cell: ({ row }) => textOrDash(row.recordId) },
      ]}
    />
  );
}

/** Built without a capture. */
function ChangeBatchesTable({ zone }: { zone: HostedZoneDetail }) {
  const { data, error, isPending, isFetching, refetch } = useChangeBatches(zone.id, true);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const rows = useMemo(
    () =>
      data?.map((batch) => ({
        ...batch,
        user: userName(batch.submittedBy),
        commentText: batch.comment ?? '',
      })),
    [data],
  );
  const { items, collectionProps, propertyFilterProps, paginationProps } = useEc2Collection(rows, {
    filteringProperties: FILTERING_PROPERTIES,
    filteringPlaceholder: 'Search',
    empty: (
      <EmptyState title="No changes" description="No changes were made to this hosted zone." />
    ),
    trackBy: 'changeId',
    pageSize,
    defaultSorting: { sortingColumn: DATE_COLUMN, isDescending: true },
  });
  const [selected] = collectionProps.selectedItems;

  return (
    <SpaceBetween size="l">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="change history"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={COLUMNS}
        selectionType="single"
        loading={isPending}
        loadingText="Loading change history"
        ariaLabels={{
          tableLabel: TITLE,
          selectionGroupLabel: 'Change selection',
          itemSelectionLabel: (_selection, batch) => `Select ${batch.changeId}`,
        }}
        header={
          <Header
            counter={`(${data?.length ?? 0})`}
            info={<InfoLink topic={TITLE} />}
            description={
              zone.changeHistory.retentionStartsAt
                ? `Changes since ${formatDateTime(zone.changeHistory.retentionStartsAt)}. Select one to see its records.`
                : 'Select a change to see its records.'
            }
            actions={
              <Button
                iconName="refresh"
                ariaLabel="Refresh change history"
                loading={isFetching && !isPending}
                onClick={() => void refetch()}
              />
            }
          >
            {TITLE}
          </Header>
        }
        filter={<PropertyFilter {...propertyFilterProps} />}
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="changes"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {selected && <RecordChangesTable zoneId={zone.id} batch={selected} />}
    </SpaceBetween>
  );
}

interface ChangeHistoryTabProps {
  zone: HostedZoneDetail;
  onUpgrade: () => void;
}

export function ChangeHistoryTab({ zone, onUpgrade }: ChangeHistoryTabProps) {
  if (zone.changeHistory.isEnabled) return <ChangeBatchesTable zone={zone} />;
  return (
    <Alert
      type="info"
      header="Change history is an advanced feature"
      action={<Button onClick={onUpgrade}>Upgrade to advanced</Button>}
    >
      Change history records every change to this hosted zone with a record-level audit trail,
      retained for 365 days. It&apos;s enabled automatically when you upgrade.
    </Alert>
  );
}
