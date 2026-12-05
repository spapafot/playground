import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useMemo, useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { ConfirmModal } from '../components/ConfirmModal';
import { formatArchitecture, formatRelativeTime } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import { useAliases, useDeleteVersion, useVersions } from '../lambda-queries';
import type { FunctionAlias, FunctionConfiguration } from '../lambda-types';
import { PublishVersionModal } from './PublishVersionModal';

const RESOURCE_LABEL = 'versions';

export interface VersionsTabProps {
  functionName: string;
}

interface VersionRow extends FunctionConfiguration {
  aliasNames: string[];
}

/** Aliases that send traffic to a version, as its main or its additional version. */
export function aliasNamesFor(version: string, aliases: FunctionAlias[]): string[] {
  return aliases
    .filter(
      (alias) => alias.functionVersion === version || version in alias.additionalVersionWeights,
    )
    .map((alias) => alias.name);
}

function columnDefinitions(functionName: string): TableProps.ColumnDefinition<VersionRow>[] {
  return [
    {
      id: 'version',
      header: 'Version',
      cell: (item) => (
        <RouterLink href={lambdaPaths.version(functionName, item.version)}>
          {item.version}
        </RouterLink>
      ),
      sortingComparator: (left, right) => Number(left.version) - Number(right.version),
      isRowHeader: true,
    },
    {
      id: 'aliases',
      header: 'Aliases',
      cell: (item) => (item.aliasNames.length > 0 ? item.aliasNames.join(', ') : EMPTY_VALUE),
    },
    {
      id: 'description',
      header: 'Description',
      cell: (item) => item.description || EMPTY_VALUE,
      sortingField: 'description',
    },
    {
      id: 'lastModified',
      header: 'Last modified',
      cell: (item) => (
        <span title={formatDateTime(item.lastModified)}>
          {formatRelativeTime(item.lastModified)}
        </span>
      ),
      sortingField: 'lastModified',
    },
    {
      id: 'architecture',
      header: 'Architecture',
      cell: (item) => formatArchitecture(item.architectures),
    },
  ];
}

export function VersionsTab({ functionName }: VersionsTabProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { data: versions, error, isPending, isFetching, refetch } = useVersions(functionName);
  const { data: aliases } = useAliases(functionName);
  const deleteVersion = useDeleteVersion(functionName);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [openModal, setOpenModal] = useState<'publish' | 'delete' | null>(null);
  // Stable column objects: the table matches its sorting column by identity
  const columns = useMemo(() => columnDefinitions(functionName), [functionName]);
  const rows: VersionRow[] = (versions ?? []).map((version) => ({
    ...version,
    aliasNames: aliasNamesFor(version.version, aliases ?? []),
  }));

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(rows, {
      filtering: {
        filteringFunction: (item, text) =>
          `${item.version} ${item.description} ${item.aliasNames.join(' ')}`
            .toLowerCase()
            .includes(text.trim().toLowerCase()),
        empty: (
          <EmptyState
            title="No versions"
            description="This function does not have any published versions."
            action={<Button onClick={() => setOpenModal('publish')}>Publish new version</Button>}
          />
        ),
        noMatch: <EmptyState title="No matches" description="No versions match the search." />,
      },
      pagination: { pageSize },
      sorting: {
        defaultState: { sortingColumn: columns[0] ?? {}, isDescending: true },
      },
      selection: { trackBy: 'version' },
    });
  const selected = collectionProps.selectedItems?.[0];

  function confirmDelete(): void {
    if (!selected) return;
    deleteVersion.mutate(selected.version, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Version ${selected.version} of function ${functionName} deleted successfully.`,
        });
        actions.setSelectedItems([]);
      },
      onError: (deleteError) =>
        reportError(deleteError, `Failed to delete version ${selected.version}`),
      onSettled: () => setOpenModal(null),
    });
  }

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel={RESOURCE_LABEL}
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columns}
        selectionType="single"
        trackBy="version"
        loading={isPending}
        loadingText="Loading versions"
        ariaLabels={{
          tableLabel: 'Versions',
          selectionGroupLabel: 'Version selection',
          itemSelectionLabel: (_selection, item) => `Select version ${item.version}`,
        }}
        header={
          <Header
            variant="h2"
            counter={`(${versions?.length ?? 0})`}
            info={<InfoLink topic="Versions" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh versions"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button disabled={!selected} onClick={() => setOpenModal('delete')}>
                  Delete version
                </Button>
                <Button onClick={() => setOpenModal('publish')}>Publish new version</Button>
              </SpaceBetween>
            }
          >
            Versions
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Search by attributes or search by keyword"
            filteringAriaLabel="Search versions"
            countText={`${filteredItemsCount ?? 0} matches`}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
          />
        }
      />
      {openModal === 'publish' && (
        <PublishVersionModal functionName={functionName} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal === 'delete' && selected && (
        <ConfirmModal
          title={`Delete version ${selected.version}`}
          confirmLabel="Delete"
          loading={deleteVersion.isPending}
          onConfirm={confirmDelete}
          onDismiss={() => setOpenModal(null)}
        >
          Deleting a version permanently removes it. Aliases that point to it must be changed first.
        </ConfirmModal>
      )}
    </SpaceBetween>
  );
}
