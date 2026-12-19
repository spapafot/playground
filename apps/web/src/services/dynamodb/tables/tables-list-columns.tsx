import Box from '@cloudscape-design/components/box';
import type { CollectionPreferencesProps } from '@cloudscape-design/components/collection-preferences';
import type { TableProps } from '@cloudscape-design/components/table';

import { RouterLink } from '../../../components/RouterLink';
import { StarredTableName } from '../components/FavoriteStar';
import { StatusLabel } from '../components/LastUpdated';
import {
  formatCapacityMode,
  formatKeyShort,
  formatSize,
  formatTableClassShort,
  getOnOffDisplay,
  getTableStatusDisplay,
} from '../dynamodb-format';
import { dynamodbPaths } from '../dynamodb-paths';
import type { TableSummary } from '../dynamodb-types';

function compareText(first: string, second: string): number {
  return first.localeCompare(second);
}

export const TABLE_COLUMN_DEFINITIONS: TableProps.ColumnDefinition<TableSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (table) => (
      <StarredTableName tableName={table.name}>
        <RouterLink href={dynamodbPaths.table(table.name)}>{table.name}</RouterLink>
      </StarredTableName>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (table) => <StatusLabel display={getTableStatusDisplay(table.status)} />,
    sortingField: 'status',
  },
  {
    id: 'partitionKey',
    header: 'Partition key',
    cell: (table) => formatKeyShort(table.partitionKey),
    sortingComparator: (first, second) =>
      compareText(formatKeyShort(first.partitionKey), formatKeyShort(second.partitionKey)),
  },
  {
    id: 'sortKey',
    header: 'Sort key',
    cell: (table) => formatKeyShort(table.sortKey),
    sortingComparator: (first, second) =>
      compareText(formatKeyShort(first.sortKey), formatKeyShort(second.sortKey)),
  },
  {
    id: 'indexes',
    header: 'Indexes',
    cell: (table) => <Box textAlign="right">{table.indexCount}</Box>,
    sortingField: 'indexCount',
  },
  {
    id: 'deletionProtection',
    header: 'Deletion protection',
    cell: (table) => <StatusLabel display={getOnOffDisplay(table.deletionProtection)} />,
    sortingComparator: (first, second) =>
      Number(first.deletionProtection) - Number(second.deletionProtection),
  },
  {
    id: 'readCapacityMode',
    header: 'Read capacity mode',
    cell: (table) => formatCapacityMode(table, table.readCapacity),
    sortingComparator: (first, second) =>
      compareText(
        formatCapacityMode(first, first.readCapacity),
        formatCapacityMode(second, second.readCapacity),
      ),
  },
  {
    id: 'writeCapacityMode',
    header: 'Write capacity mode',
    cell: (table) => formatCapacityMode(table, table.writeCapacity),
    sortingComparator: (first, second) =>
      compareText(
        formatCapacityMode(first, first.writeCapacity),
        formatCapacityMode(second, second.writeCapacity),
      ),
  },
  {
    id: 'totalSize',
    header: 'Total size',
    cell: (table) => formatSize(table.sizeBytes),
    sortingField: 'sizeBytes',
  },
  {
    id: 'tableClass',
    header: 'Table class',
    cell: (table) => formatTableClassShort(table.tableClass),
    sortingField: 'tableClass',
  },
];

export const DEFAULT_CONTENT_DISPLAY: CollectionPreferencesProps.ContentDisplayColumn[] =
  TABLE_COLUMN_DEFINITIONS.map((column) => ({ id: column.id ?? '', visible: true }));

export const CONTENT_DISPLAY_OPTIONS: CollectionPreferencesProps.ContentDisplayOption[] =
  TABLE_COLUMN_DEFINITIONS.map((column) => ({
    id: column.id ?? '',
    label: String(column.header),
    // The name links to the table, so it cannot be hidden
    alwaysVisible: column.id === 'name',
  }));
