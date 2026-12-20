import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { DeleteResourceModal } from '../../../../components/DeleteResourceModal';
import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { useFollowLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { StatusLabel } from '../../components/LastUpdated';
import {
  formatCount,
  formatKeyLong,
  formatProjection,
  formatSize,
  getTableStatusDisplay,
} from '../../dynamodb-format';
import { dynamodbPaths } from '../../dynamodb-paths';
import { isTableBusy, useDeleteGlobalIndex, useDeleteVectorIndex } from '../../dynamodb-queries';
import type { TableDetail, TableIndex, TableStatus, VectorIndex } from '../../dynamodb-types';
import { formatDistanceFunction } from '../../indexes/IndexFormFields';

const BUSY_DESCRIPTION =
  'DynamoDB creates or deletes one index at a time. Wait until the table and its indexes are active.';

function IndexStatus({ status }: { status: string | null }) {
  return status ? (
    <StatusLabel display={getTableStatusDisplay(status as TableStatus)} />
  ) : (
    <>{EMPTY_VALUE}</>
  );
}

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

type IndexToDelete = { kind: 'GSI' | 'VECTOR'; name: string };

export function IndexesTab({ table }: { table: TableDetail }) {
  const followLink = useFollowLink();
  const globalIndexes = table.indexes.filter((index) => index.kind === 'GSI');
  const localIndexes = table.indexes.filter((index) => index.kind === 'LSI');
  const [selectedGlobal, setSelectedGlobal] = useState<string | null>(null);
  const [selectedVector, setSelectedVector] = useState<string | null>(null);
  const [indexToDelete, setIndexToDelete] = useState<IndexToDelete | null>(null);
  const deleteGlobalIndex = useDeleteGlobalIndex(table.name);
  const deleteVectorIndex = useDeleteVectorIndex(table.name);
  const isBusy = isTableBusy(table);
  const isOnDemand = table.billingMode === 'PAY_PER_REQUEST';
  // Selections are held by name, so a refetched table keeps them while the index exists
  const globalSelection = globalIndexes.filter((index) => index.name === selectedGlobal);
  const vectorSelection = table.vectorIndexes.filter((index) => index.name === selectedVector);

  return (
    <SpaceBetween size="l">
      <Table
        variant="container"
        items={globalIndexes}
        trackBy="name"
        selectionType="single"
        selectedItems={globalSelection}
        onSelectionChange={({ detail }) => setSelectedGlobal(detail.selectedItems[0]?.name ?? null)}
        ariaLabels={{
          tableLabel: 'Global secondary indexes',
          selectionGroupLabel: 'Global secondary indexes',
          itemSelectionLabel: (_, index) => index.name,
        }}
        header={
          <Header
            variant="h2"
            counter={`(${globalIndexes.length})`}
            info={<InfoLink topic="Global secondary indexes" />}
            description={isBusy ? BUSY_DESCRIPTION : undefined}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={isBusy || globalSelection.length === 0}
                  onClick={() =>
                    selectedGlobal && setIndexToDelete({ kind: 'GSI', name: selectedGlobal })
                  }
                >
                  Delete
                </Button>
                <Button
                  disabled={isBusy}
                  href={dynamodbPaths.createIndex(table.name)}
                  onFollow={followLink}
                >
                  Create index
                </Button>
              </SpaceBetween>
            }
          >
            Global secondary indexes
          </Header>
        }
        columnDefinitions={[
          NAME_COLUMN,
          {
            id: 'status',
            header: 'Status',
            cell: (index) => <IndexStatus status={index.status} />,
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
      <Table
        variant="container"
        items={table.vectorIndexes}
        trackBy="name"
        selectionType="single"
        selectedItems={vectorSelection}
        onSelectionChange={({ detail }) => setSelectedVector(detail.selectedItems[0]?.name ?? null)}
        ariaLabels={{
          tableLabel: 'Vector indexes',
          selectionGroupLabel: 'Vector indexes',
          itemSelectionLabel: (_, index) => index.name,
        }}
        header={
          <Header
            variant="h2"
            counter={`(${table.vectorIndexes.length})`}
            info={<InfoLink topic="Vector indexes" />}
            description={
              isOnDemand
                ? 'Vector indexes find the items whose vectors are most similar to a search vector.'
                : 'Vector indexes find similar items. They need an on-demand table.'
            }
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={isBusy || vectorSelection.length === 0}
                  onClick={() =>
                    selectedVector && setIndexToDelete({ kind: 'VECTOR', name: selectedVector })
                  }
                >
                  Delete
                </Button>
                <Button
                  disabled={isBusy || !isOnDemand}
                  href={dynamodbPaths.createVectorIndex(table.name)}
                  onFollow={followLink}
                >
                  Create vector index
                </Button>
              </SpaceBetween>
            }
          >
            Vector indexes
          </Header>
        }
        columnDefinitions={VECTOR_COLUMNS}
        empty={<EmptyState title="No vector indexes" description="No vector indexes to display." />}
      />
      {indexToDelete && (
        <DeleteResourceModal
          resourceType="index"
          name={indexToDelete.name}
          deletion={indexToDelete.kind === 'GSI' ? deleteGlobalIndex : deleteVectorIndex}
          variables={indexToDelete.name}
          onDismiss={() => setIndexToDelete(null)}
          onDeleted={() =>
            indexToDelete.kind === 'GSI' ? setSelectedGlobal(null) : setSelectedVector(null)
          }
        >
          Queries and searches that use the index stop working.
        </DeleteResourceModal>
      )}
    </SpaceBetween>
  );
}

const VECTOR_COLUMNS: TableProps.ColumnDefinition<VectorIndex>[] = [
  { id: 'name', header: 'Name', cell: (index) => index.name, isRowHeader: true },
  { id: 'status', header: 'Status', cell: (index) => <IndexStatus status={index.status} /> },
  { id: 'attribute', header: 'Vector attribute', cell: (index) => index.vectorAttribute },
  { id: 'dimensions', header: 'Dimensions', cell: (index) => formatCount(index.dimensions) },
  {
    id: 'distance',
    header: 'Distance function',
    cell: (index) => formatDistanceFunction(index.distanceFunction),
  },
  {
    id: 'projection',
    header: 'Projected attributes',
    cell: (index) => formatProjection(index.projectionType, index.nonKeyAttributes),
  },
  { id: 'itemCount', header: 'Item count', cell: (index) => formatCount(index.itemCount) },
];
