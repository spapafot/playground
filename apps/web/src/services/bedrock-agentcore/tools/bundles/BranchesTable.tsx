import { useCollection } from '@cloudscape-design/collection-hooks';
import Header from '@cloudscape-design/components/header';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { matchCountText } from '../../../../utils/match-count';
import { matchesAny } from '../components/table-labels';
import { utcOffsetLabel } from '../tools-format';
import { toolsPaths } from '../tools-paths';
import { useConfigurationBundleVersions } from '../tools-queries';
import type { BundleVersionSummary } from '../tools-types';
import { type BranchRow, toBranchRows } from './bundle-branches';

function branchColumns(bundleId: string): TableProps.ColumnDefinition<BranchRow>[] {
  return [
    {
      id: 'name',
      header: 'Branch/Version',
      cell: ({ name, parentId }) =>
        parentId === null ? (
          name
        ) : (
          <RouterLink href={toolsPaths.bundleVersion(bundleId, name)}>{name}</RouterLink>
        ),
      sortingField: 'name',
      isRowHeader: true,
      width: 360,
    },
    {
      id: 'commitMessage',
      header: 'Commit message',
      cell: ({ commitMessage }) => commitMessage ?? EMPTY_VALUE,
      sortingField: 'commitMessage',
      width: 260,
    },
    {
      id: 'createdAt',
      header: `Creation time (${utcOffsetLabel()})`,
      cell: ({ createdAt }) => formatDateTime(createdAt),
      sortingField: 'createdAt',
      width: 330,
    },
    {
      id: 'createdBy',
      header: 'Created by',
      cell: ({ createdBy }) => createdBy ?? EMPTY_VALUE,
      sortingField: 'createdBy',
      width: 160,
    },
  ];
}

interface LoadedBranchesProps {
  bundleId: string;
  versions: readonly BundleVersionSummary[];
}

function LoadedBranches({ bundleId, versions }: LoadedBranchesProps) {
  const rows = toBranchRows(versions);
  const branches = rows.filter(({ parentId }) => parentId === null);
  const [closedIds, setClosedIds] = useState<ReadonlySet<string>>(new Set());
  const { items, collectionProps, filterProps, filteredItemsCount } = useCollection(rows, {
    filtering: {
      filteringFunction: ({ name, commitMessage }, text) => matchesAny([name, commitMessage], text),
      empty: <EmptyState title="No branches" description="No branches to display." />,
      noMatch: (
        <EmptyState title="No matches" description="No branch or version matches the search." />
      ),
    },
    sorting: {},
    expandableRows: {
      getId: ({ id }) => id,
      getParentId: ({ parentId }) => parentId,
    },
  });

  // Branches start open. Only those that the user closed are remembered, so a search or a new
  // version closes none.
  const expandableRows: TableProps.ExpandableRows<BranchRow> | undefined =
    collectionProps.expandableRows && {
      ...collectionProps.expandableRows,
      expandedItems: branches.filter(({ id }) => !closedIds.has(id)),
      onExpandableItemToggle: ({ detail }) =>
        setClosedIds((current) => {
          const next = new Set(current);
          if (detail.expanded) next.delete(detail.item.id);
          else next.add(detail.item.id);
          return next;
        }),
    };

  return (
    <Table
      {...collectionProps}
      expandableRows={expandableRows}
      items={items}
      columnDefinitions={branchColumns(bundleId)}
      variant="container"
      resizableColumns
      trackBy="id"
      ariaLabels={{
        tableLabel: 'Branches',
        expandButtonLabel: ({ name }) => `Show the versions of ${name}`,
        collapseButtonLabel: ({ name }) => `Hide the versions of ${name}`,
      }}
      header={
        <Header
          counter={`(${branches.length})`}
          info={<InfoLink topic="Branches" />}
          description="A snapshot of the configuration bundle created automatically with each update, allowing you to track changes, manage rollbacks, and reference specific states."
        >
          Branches
        </Header>
      }
      filter={
        <TextFilter
          {...filterProps}
          filteringPlaceholder="Find branch or version"
          filteringAriaLabel="Find branch or version"
          countText={matchCountText(filteredItemsCount)}
        />
      }
    />
  );
}

/** The branches of a configuration bundle with their versions. */
export function BranchesTable({ bundleId }: { bundleId: string }) {
  const { data: versions, error, refetch } = useConfigurationBundleVersions(bundleId);
  if (versions) return <LoadedBranches bundleId={bundleId} versions={versions} />;
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="branches" onRetry={() => void refetch()} />
    );
  }
  return <LoadingState text="Loading branches" />;
}
