import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useCollection } from '@cloudscape-design/collection-hooks';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { matchCountText } from '../../../utils/match-count';
import { protectionKey } from '../records/record-names';
import type { HostedZoneDetail, RecordProtection } from '../route53-types';
import { useRecordProtections } from '../zone-features-queries';
import { AddProtectionModal } from './AddProtectionModal';
import { UnprotectRecordsModal } from './ProtectionModals';

const TITLE = 'Record protections';
const NAME_COLUMN: TableProps.ColumnDefinition<RecordProtection> = {
  id: 'name',
  header: 'Record name',
  cell: ({ recordName }) => recordName,
  sortingField: 'recordName',
  isRowHeader: true,
};
const COLUMNS: TableProps.ColumnDefinition<RecordProtection>[] = [
  NAME_COLUMN,
  {
    id: 'type',
    header: 'Record type',
    cell: ({ recordType }) => recordType,
    sortingField: 'recordType',
  },
  { id: 'comment', header: 'Comment', cell: ({ comment }) => comment ?? EMPTY_VALUE },
];

export function RecordProtectionsTab({ zone }: { zone: HostedZoneDetail }) {
  const { data, error, isPending, isFetching, refetch } = useRecordProtections(zone.id);
  const [isAdding, setIsAdding] = useState(false);
  // As selected when the dialog opened: the refreshed list drops the removed rows
  const [removed, setRemoved] = useState<RecordProtection[] | null>(null);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(data ?? [], {
      filtering: {
        empty: (
          <EmptyState
            title="No record protections"
            description="No record protections have been added to records in this hosted zone."
            action={<Button onClick={() => setIsAdding(true)}>Add record protection</Button>}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No record protection matches the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      sorting: { defaultState: { sortingColumn: NAME_COLUMN } },
      pagination: { pageSize },
      selection: { trackBy: protectionKey },
    });
  const selected = [...(collectionProps.selectedItems ?? [])];

  return (
    <SpaceBetween size="l">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="record protections"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={COLUMNS}
        selectionType="multi"
        loading={isPending}
        loadingText="Loading record protections"
        ariaLabels={{
          tableLabel: TITLE,
          selectionGroupLabel: 'Record protection selection',
          allItemsSelectionLabel: () => 'Select all record protections',
          itemSelectionLabel: (_selection, { recordName, recordType }) =>
            `Select ${recordName} ${recordType}`,
        }}
        header={
          <Header
            counter={`(${data?.length ?? 0})`}
            info={<InfoLink topic={TITLE} />}
            description="A record protection covers every record with the same name and type, whatever its set identifier. To modify a protected record, remove its protection first, make changes, then re-add the protection. A record protection can exist without a matching record (a reserved name). Reserved names appear here but not on the Records tab."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh record protections"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button disabled={selected.length === 0} onClick={() => setRemoved(selected)}>
                  Remove record protections
                </Button>
                <Button onClick={() => setIsAdding(true)}>Add record protection</Button>
              </SpaceBetween>
            }
          >
            {TITLE}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Search"
            filteringAriaLabel="Search record protections"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="record protections"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {isAdding && <AddProtectionModal zone={zone} onDismiss={() => setIsAdding(false)} />}
      {removed && (
        <UnprotectRecordsModal zoneId={zone.id} keys={removed} onDismiss={() => setRemoved(null)} />
      )}
    </SpaceBetween>
  );
}
