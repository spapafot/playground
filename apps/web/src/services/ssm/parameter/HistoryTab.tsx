import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { PAGINATION_LABELS } from '../components/pagination-labels';
import { TierBadge } from '../components/TierBadge';
import { formatGmt } from '../ssm-format';
import { useParameterHistory } from '../ssm-queries';
import type { ParameterVersion } from '../ssm-types';
import { ManageLabelsModal } from './ManageLabelsModal';

const TITLE = 'Versions';

function labelsText({ labels }: ParameterVersion): string {
  return labels.join(', ');
}

const VERSION_COLUMN: TableProps.ColumnDefinition<ParameterVersion> = {
  id: 'version',
  header: 'Version',
  cell: ({ version }) => version,
  sortingField: 'version',
  isRowHeader: true,
  width: 110,
};
const COLUMNS: TableProps.ColumnDefinition<ParameterVersion>[] = [
  VERSION_COLUMN,
  { id: 'tier', header: 'Tier', cell: ({ tier }) => <TierBadge tier={tier} />, width: 110 },
  {
    id: 'labels',
    header: 'Labels',
    cell: (version) => labelsText(version) || EMPTY_VALUE,
    sortingComparator: (left, right) => labelsText(left).localeCompare(labelsText(right)),
    width: 330,
  },
  {
    id: 'keyId',
    header: 'Key ID',
    cell: ({ keyId }) => keyId ?? EMPTY_VALUE,
    sortingField: 'keyId',
    width: 330,
  },
  {
    id: 'lastModifiedDate',
    header: 'Last modified date',
    cell: ({ lastModifiedDate }) => formatGmt(lastModifiedDate),
    sortingField: 'lastModifiedDate',
    width: 330,
  },
  {
    id: 'lastModifiedUser',
    header: 'Last modified user',
    cell: ({ lastModifiedUser }) => lastModifiedUser ?? EMPTY_VALUE,
    sortingField: 'lastModifiedUser',
    width: 206,
  },
];

export function HistoryTab({ parameterName }: { parameterName: string }) {
  const { data, error, isPending, isFetching, refetch } = useParameterHistory(parameterName);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [labelledVersion, setLabelledVersion] = useState<ParameterVersion | null>(null);
  const versions = data ?? [];
  const { items, collectionProps, paginationProps } = useCollection(versions, {
    pagination: { pageSize },
    sorting: { defaultState: { sortingColumn: VERSION_COLUMN, isDescending: true } },
    selection: { trackBy: (version) => String(version.version) },
  });
  // The collection keeps the row from before a refresh, with its old labels
  const selected = versions.find(
    ({ version }) => version === collectionProps.selectedItems?.[0]?.version,
  );

  function manageLabels(version: ParameterVersion): void {
    setLabelledVersion(version);
    // The dialog says which version loses a label, also one that was attached elsewhere
    void refetch();
  }

  if (error && !data) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="versions" onRetry={() => void refetch()} />
    );
  }
  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="versions" onRetry={() => void refetch()} />
      )}
      <Table
        {...collectionProps}
        items={items}
        selectedItems={selected ? [selected] : []}
        columnDefinitions={COLUMNS}
        selectionType="single"
        trackBy={(version) => String(version.version)}
        resizableColumns
        wrapLines
        loading={isPending}
        loadingText="Loading versions"
        enableKeyboardNavigation
        empty={
          <EmptyState title="No versions" description="The versions of this parameter show here." />
        }
        ariaLabels={{
          selectionGroupLabel: 'Version selection',
          itemSelectionLabel: (_selection, { version }) => `Version ${version}`,
          tableLabel: TITLE,
        }}
        header={
          <Header
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button disabled={!selected} onClick={() => selected && manageLabels(selected)}>
                  Manage labels
                </Button>
              </SpaceBetween>
            }
          >
            {TITLE}
          </Header>
        }
        pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="versions"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {labelledVersion && (
        <ManageLabelsModal
          parameterName={parameterName}
          version={labelledVersion}
          versions={versions}
          onDismiss={() => setLabelledVersion(null)}
        />
      )}
    </SpaceBetween>
  );
}
