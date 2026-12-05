import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { EMPTY_VALUE } from '../../../../config';
import { StatusLabel } from '../../components/LastUpdated';
import {
  formatCount,
  formatKeyLong,
  formatProjection,
  formatSize,
  getTableStatusDisplay,
} from '../../dynamodb-format';
import type { TableDetail, TableIndex, TableStatus } from '../../dynamodb-types';

function formatIndexCapacity(table: TableDetail, units: number | null): string {
  if (table.billingMode !== 'PROVISIONED') {
    return 'On-demand';
  }
  return units === null ? EMPTY_VALUE : String(units);
}

function sharedColumns(): TableProps.ColumnDefinition<TableIndex>[] {
  return [
    {
      id: 'partitionKey',
      header: 'Partition key',
      cell: (index) => formatKeyLong(index.partitionKey),
    },
    { id: 'sortKey', header: 'Sort key', cell: (index) => formatKeyLong(index.sortKey) },
  ];
}

function sizeColumns(): TableProps.ColumnDefinition<TableIndex>[] {
  return [
    {
      id: 'projection',
      header: 'Projected attributes',
      cell: (index) => formatProjection(index.projectionType, index.nonKeyAttributes),
    },
    { id: 'size', header: 'Size', cell: (index) => formatSize(index.sizeBytes) },
    { id: 'itemCount', header: 'Item count', cell: (index) => formatCount(index.itemCount) },
  ];
}

const NAME_COLUMN: TableProps.ColumnDefinition<TableIndex> = {
  id: 'name',
  header: 'Name',
  cell: (index) => index.name,
  isRowHeader: true,
};

export function IndexesTab({ table }: { table: TableDetail }) {
  const globalIndexes = table.indexes.filter((index) => index.kind === 'GSI');
  const localIndexes = table.indexes.filter((index) => index.kind === 'LSI');

  return (
    <SpaceBetween size="l">
      <Table
        variant="container"
        items={globalIndexes}
        trackBy="name"
        ariaLabels={{ tableLabel: 'Global secondary indexes' }}
        header={
          <Header
            variant="h2"
            counter={`(${globalIndexes.length})`}
            info={<InfoLink topic="Global secondary indexes" />}
          >
            Global secondary indexes
          </Header>
        }
        columnDefinitions={[
          NAME_COLUMN,
          {
            id: 'status',
            header: 'Status',
            cell: (index) =>
              index.status ? (
                <StatusLabel display={getTableStatusDisplay(index.status as TableStatus)} />
              ) : (
                EMPTY_VALUE
              ),
          },
          ...sharedColumns(),
          {
            id: 'readCapacity',
            header: 'Read capacity',
            cell: (index) => formatIndexCapacity(table, index.readCapacity),
          },
          {
            id: 'writeCapacity',
            header: 'Write capacity',
            cell: (index) => formatIndexCapacity(table, index.writeCapacity),
          },
          ...sizeColumns(),
        ]}
        empty={
          <EmptyState
            title="No global secondary indexes"
            description="No global secondary indexes to display."
          />
        }
      />
      <Table
        variant="container"
        items={localIndexes}
        trackBy="name"
        ariaLabels={{ tableLabel: 'Local secondary indexes' }}
        header={
          <Header
            variant="h2"
            counter={`(${localIndexes.length})`}
            info={<InfoLink topic="Local secondary indexes" />}
          >
            Local secondary indexes
          </Header>
        }
        columnDefinitions={[NAME_COLUMN, ...sharedColumns(), ...sizeColumns()]}
        empty={
          <EmptyState
            title="No local secondary indexes"
            description="No local secondary indexes to display."
          />
        }
      />
    </SpaceBetween>
  );
}
