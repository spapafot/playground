import { useEffect, type ReactNode } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { dynamodbPaths, readItemKey } from '../dynamodb-paths';
import { useItem, useTable } from '../dynamodb-queries';
import type { Item, TableDetail } from '../dynamodb-types';
import { rememberOpenedTable } from '../explore/last-opened-table';
import { ItemEditor, type ItemEditorMode } from './ItemEditor';

function useEditorTable() {
  const { table: tableName = '' } = useParams();
  const tableQuery = useTable(tableName);

  useEffect(() => {
    if (tableName) {
      rememberOpenedTable(tableName);
    }
  }, [tableName]);

  return { tableName, ...tableQuery };
}

interface TableGateProps {
  tableName: string;
  table: TableDetail | undefined;
  error: ReturnType<typeof useTable>['error'];
  onRetry: () => void;
  children: (table: TableDetail) => ReactNode;
}

/** Shows the loading, not found and error states until the table's key schema is known. */
function TableGate({ tableName, table, error, onRetry, children }: TableGateProps) {
  if (!table && error && isNotFound(error)) {
    return (
      <NotFoundState
        title="Table not found"
        message={`The table ${tableName} does not exist.`}
        backHref={dynamodbPaths.tables}
        backText="View tables"
      />
    );
  }
  if (!table && error) {
    return <ResourceErrorAlert error={error} resourceLabel="table" onRetry={onRetry} />;
  }
  if (!table) {
    return <LoadingState text="Loading table" />;
  }
  return <>{children(table)}</>;
}

export function CreateItemPage() {
  const { tableName, data: table, error, refetch } = useEditorTable();
  return (
    <TableGate tableName={tableName} table={table} error={error} onRetry={() => void refetch()}>
      {(loadedTable) => <ItemEditor mode="create" table={loadedTable} initialItem={null} />}
    </TableGate>
  );
}

interface ExistingItemEditorProps {
  mode: Exclude<ItemEditorMode, 'create'>;
  table: TableDetail;
  itemKey: Item | null;
}

function ExistingItemEditor({ mode, table, itemKey }: ExistingItemEditorProps) {
  const query = useItem(table.name, itemKey);
  const { error, refetch } = query;
  const item = freshData(query);
  const backHref = dynamodbPaths.exploreTable(table.name);
  const backText = `Explore items: ${table.name}`;

  if (!itemKey || (!item && error && isNotFound(error))) {
    return (
      <NotFoundState
        title="Item not found"
        message={`The item does not exist in ${table.name}.`}
        backHref={backHref}
        backText={backText}
      />
    );
  }
  if (error && !item) {
    return <ResourceErrorAlert error={error} resourceLabel="item" onRetry={() => void refetch()} />;
  }
  if (!item) {
    return <LoadingState text="Loading item" />;
  }
  return <ItemEditor mode={mode} table={table} itemKey={itemKey} initialItem={item} />;
}

function ExistingItemPage({ mode }: { mode: Exclude<ItemEditorMode, 'create'> }) {
  const { tableName, data: table, error, refetch } = useEditorTable();
  const [searchParams] = useSearchParams();
  const itemKey = readItemKey(searchParams);

  return (
    <TableGate tableName={tableName} table={table} error={error} onRetry={() => void refetch()}>
      {(loadedTable) => <ExistingItemEditor mode={mode} table={loadedTable} itemKey={itemKey} />}
    </TableGate>
  );
}

export function EditItemPage() {
  return <ExistingItemPage mode="edit" />;
}

export function DuplicateItemPage() {
  return <ExistingItemPage mode="duplicate" />;
}
