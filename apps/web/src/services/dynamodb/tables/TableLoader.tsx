import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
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

/** The loading, not found and error states every page of one table shares. */
export function TableLoader({ children }: TableLoaderProps) {
  const { name: tableName = '' } = useParams();
  const { data: table, error, refetch } = useTable(tableName);

  if (error && isNotFound(error)) {
    return (
      <NotFoundState
        title="Table not found"
        message={`The table ${tableName} does not exist in this Region.`}
        backHref={dynamodbPaths.tables}
        backText="Go to Tables"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="table" onRetry={() => void refetch()} />
    );
  }
  if (!table) {
    return <LoadingState text="Loading table" />;
  }
  return <>{children(table)}</>;
}
