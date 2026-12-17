import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { externalPaths, lambdaPaths } from '../lambda-paths';
import { useConnectedDatabases, type Database } from './rds-databases-api';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<Database>[] = [
  {
    id: 'identifier',
    header: 'DB identifier',
    cell: ({ kind, identifier }) => (
      <RouterLink href={externalPaths.rdsDatabase(kind, identifier)}>{identifier}</RouterLink>
    ),
    isRowHeader: true,
  },
  { id: 'engine', header: 'Engine', cell: (item) => item.engine },
  { id: 'status', header: 'Status', cell: (item) => item.status },
  {
    id: 'endpoint',
    header: 'Endpoint',
    cell: ({ endpoint, port }) => (endpoint ? `${endpoint}:${port ?? ''}` : EMPTY_VALUE),
  },
];

/** Configuration > RDS databases. */
export function RdsDatabasesSection({ functionName }: { functionName: string }) {
  const navigate = useNavigate();
  const { data, error, isPending, isFetching, refetch } = useConnectedDatabases(functionName);
  const goToConnect = () => navigate(lambdaPaths.connectDatabase(functionName));

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="RDS databases"
        onRetry={() => void refetch()}
      />
    );
  }
  return (
    <Table
      items={data ?? []}
      columnDefinitions={COLUMN_DEFINITIONS}
      trackBy="identifier"
      loading={isPending}
      loadingText="Loading RDS databases"
      ariaLabels={{ tableLabel: 'RDS databases' }}
      header={
        <Header
          variant="h2"
          counter={`(${data?.length ?? 0})`}
          info={<InfoLink topic="RDS databases" />}
          description="The databases whose security groups let this function in."
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh RDS databases"
                loading={isFetching && !isPending}
                onClick={() => void refetch()}
              />
              <Button onClick={goToConnect}>Connect to RDS database</Button>
            </SpaceBetween>
          }
        >
          RDS databases
        </Header>
      }
      empty={
        <EmptyState
          title="No RDS databases"
          description="This function isn't connected to an RDS database."
          action={<Button onClick={goToConnect}>Connect to RDS database</Button>}
        />
      }
    />
  );
}
