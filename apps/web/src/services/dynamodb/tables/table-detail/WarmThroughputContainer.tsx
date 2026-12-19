import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Table from '@cloudscape-design/components/table';

import { InfoLink } from '../../../../components/InfoLink';
import { useFollowLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { StatusLabel } from '../../components/LastUpdated';
import { formatCount } from '../../dynamodb-format';
import { dynamodbPaths } from '../../dynamodb-paths';
import type { TableDetail, WarmThroughput } from '../../dynamodb-types';

interface WarmThroughputRow {
  name: string;
  type: string;
  warmThroughput: WarmThroughput;
}

function WarmThroughputStatus({ status }: { status: string | null }) {
  if (status === 'UPDATING') {
    return <StatusLabel display={{ type: 'in-progress', text: 'Updating' }} />;
  }
  return <StatusLabel display={{ type: 'success', text: 'Active' }} />;
}

/** Built from the captured description and columns; the values come from DescribeTable. */
export function WarmThroughputContainer({ table }: { table: TableDetail }) {
  const followLink = useFollowLink();
  const rows: WarmThroughputRow[] = table.warmThroughput
    ? [{ name: table.name, type: 'Table', warmThroughput: table.warmThroughput }]
    : [];

  return (
    <Table
      variant="container"
      items={rows}
      trackBy="name"
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Warm throughput" />}
          description="Prepare your table for planned peak events, without impacting your application performance or availability."
          actions={
            <Button
              href={dynamodbPaths.editWarmThroughput(table.name)}
              onFollow={followLink}
              disabled={!table.warmThroughput}
            >
              Edit
            </Button>
          }
        >
          Warm throughput
        </Header>
      }
      columnDefinitions={[
        { id: 'name', header: 'Name', cell: (row) => row.name, isRowHeader: true },
        {
          id: 'status',
          header: 'Status',
          cell: (row) => <WarmThroughputStatus status={row.warmThroughput.status} />,
        },
        { id: 'type', header: 'Type', cell: (row) => row.type },
        {
          id: 'read',
          header: 'Read units per second',
          cell: (row) => formatCount(row.warmThroughput.readUnitsPerSecond),
        },
        {
          id: 'write',
          header: 'Write units per second',
          cell: (row) => formatCount(row.warmThroughput.writeUnitsPerSecond),
        },
      ]}
      empty={EMPTY_VALUE}
    />
  );
}
