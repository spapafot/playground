import { useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { dynamodbPaths } from '../dynamodb-paths';
import { useTable } from '../dynamodb-queries';
import type { TableDetail } from '../dynamodb-types';

interface TableLoaderProps {
  /** Renders the page once the table of the :name route is loaded. */
  children: (table: TableDetail) => ReactNode;
}

/** Keeps the table as the form was opened with it: a save is the difference from that. */
function OpenedTable({ table, children }: TableLoaderProps & { table: TableDetail }) {
  const [openedTable] = useState(table);
  return <>{children(openedTable)}</>;
}

/** The loading, not found and error states every form page of one table shares. */
export function TableLoader({ children }: TableLoaderProps) {
  const { name: tableName = '' } = useParams();
  const query = useTable(tableName);
  const { error, refetch } = query;
  const table = freshData(query);

  if (!table && error && isNotFound(error)) {
    return (
      <NotFoundState
        title="Table not found"
        message={`The table ${tableName} does not exist in this Region.`}
        backHref={dynamodbPaths.tables}
        backText="Go to Tables"
      />
    );
  }
  if (!table && error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="table" onRetry={() => void refetch()} />
    );
  }
  if (!table) {
    return <LoadingState text="Loading table" />;
  }
  return (
    <OpenedTable key={tableName} table={table}>
      {children}
    </OpenedTable>
  );
}
