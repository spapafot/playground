import { useCollection } from '@cloudscape-design/collection-hooks';
import Header from '@cloudscape-design/components/header';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useMemo } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { ObjectNameCell } from '../components/ObjectNameCell';
import {
  compareObjectNames,
  formatRowLastModified,
  formatRowSize,
  formatRowType,
  getRowId,
} from '../s3-format';
import type { ObjectRow } from '../s3-types';
import { matchCountText } from '../../../utils/match-count';

const NAME_COLUMN_ID = 'name';

function buildColumnDefinitions(
  bucketName: string,
  hasVersions: boolean,
): TableProps.ColumnDefinition<ObjectRow>[] {
  const versionColumn: TableProps.ColumnDefinition<ObjectRow> = {
    id: 'versionId',
    header: 'Version ID',
    cell: (row) => (row.kind === 'file' && row.version?.id) || '-',
  };
  return [
    {
      id: NAME_COLUMN_ID,
      header: 'Name',
      cell: (row) => <ObjectNameCell bucketName={bucketName} row={row} />,
      sortingField: NAME_COLUMN_ID,
      sortingComparator: compareObjectNames,
      isRowHeader: true,
    },
    ...(hasVersions ? [versionColumn] : []),
    { id: 'type', header: 'Type', cell: formatRowType },
    { id: 'lastModified', header: 'Last modified', cell: formatRowLastModified },
    { id: 'size', header: 'Size', cell: formatRowSize },
  ];
}

function matchesName(row: ObjectRow, filteringText: string): boolean {
  return row.name.toLowerCase().includes(filteringText.trim().toLowerCase());
}

/** The objects and folders an action page was opened for. */
export function SpecifiedObjectsTable({
  bucketName,
  rows,
}: {
  bucketName: string;
  rows: ObjectRow[];
}) {
  const hasVersions = rows.some((row) => row.kind === 'file' && row.version);
  const columnDefinitions = useMemo(
    () => buildColumnDefinitions(bucketName, hasVersions),
    [bucketName, hasVersions],
  );
  const { items, collectionProps, filterProps, filteredItemsCount } = useCollection(rows, {
    filtering: {
      filteringFunction: matchesName,
      noMatch: <EmptyState title="No matches" description="No objects match the filter." />,
    },
    sorting: {
      defaultState: {
        sortingColumn: { sortingField: NAME_COLUMN_ID, sortingComparator: compareObjectNames },
      },
    },
  });

  return (
    <Table
      {...collectionProps}
      items={items}
      columnDefinitions={columnDefinitions}
      variant="container"
      trackBy={getRowId}
      ariaLabels={{ tableLabel: 'Specified objects' }}
      header={<Header variant="h2">Specified objects</Header>}
      filter={
        <TextFilter
          {...filterProps}
          filteringPlaceholder="Find objects by name"
          filteringAriaLabel="Find objects by name"
          countText={matchCountText(filteredItemsCount)}
        />
      }
    />
  );
}
