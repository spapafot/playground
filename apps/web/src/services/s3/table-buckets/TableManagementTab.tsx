import Box from '@cloudscape-design/components/box';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';

import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { tableBucketName } from './replication-form';
import { ReplicationSection } from './ReplicationSection';
import type { ReplicationDestinationStatus, TableDetail, TableId } from './table-buckets-types';
import {
  useDeleteTableReplication,
  usePutTableReplication,
  useTableReplication,
} from './table-settings-queries';

const TABLE_ARN_SEPARATOR = '/table/';

function ReplicationStatus({ status }: { status: string }) {
  if (status === 'completed') return <StatusIndicator type="success">Completed</StatusIndicator>;
  if (status === 'failed') return <StatusIndicator type="error">Failed</StatusIndicator>;
  if (status === 'pending') return <StatusIndicator type="pending">Pending</StatusIndicator>;
  return <>{status || EMPTY_VALUE}</>;
}

function ReplicationStatusTable({
  destinations,
}: {
  destinations: ReplicationDestinationStatus[];
}) {
  return (
    <Table
      items={destinations}
      trackBy="bucketArn"
      header={
        <Header
          variant="h2"
          counter={`(${destinations.length})`}
          description="The replicas of this table, from its own configuration or its table bucket's."
        >
          Table replication status
        </Header>
      }
      empty={<Box textAlign="center">This table isn't replicated.</Box>}
      columnDefinitions={[
        {
          id: 'bucket',
          header: 'Destination table bucket',
          cell: ({ bucketArn }) => tableBucketName(bucketArn),
          isRowHeader: true,
        },
        {
          id: 'table',
          header: 'Destination table ARN',
          cell: ({ tableArn }) => tableArn ?? EMPTY_VALUE,
        },
        {
          id: 'status',
          header: 'Status',
          cell: ({ status }) => <ReplicationStatus status={status} />,
        },
        {
          id: 'lastReplicated',
          header: 'Last replicated',
          cell: ({ lastReplicated }) => formatDateTime(lastReplicated),
        },
        {
          id: 'failure',
          header: 'Failure message',
          cell: ({ failureMessage }) => failureMessage ?? EMPTY_VALUE,
        },
      ]}
    />
  );
}

export function TableManagementTab({ table, id }: { table: TableDetail; id: TableId }) {
  const query = useTableReplication(id);
  const putReplication = usePutTableReplication(id);
  const deleteReplication = useDeleteTableReplication(id);
  const bucketArn = table.arn.split(TABLE_ARN_SEPARATOR)[0] ?? '';

  if (query.isPending) return <StatusIndicator type="loading">Loading replication</StatusIndicator>;
  if (query.error) return <Box color="text-status-error">{query.error.message}</Box>;
  return (
    <SpaceBetween size="l">
      <ReplicationSection
        title="Table replication configuration"
        description="Replicates this table to other table buckets. It applies besides the table bucket's configuration."
        emptyText="This table has no replication configuration of its own."
        configuration={query.data.configuration}
        sourceBucketArn={bucketArn}
        putMutation={putReplication}
        deleteMutation={deleteReplication}
      />
      <ReplicationStatusTable destinations={query.data.destinations} />
    </SpaceBetween>
  );
}
