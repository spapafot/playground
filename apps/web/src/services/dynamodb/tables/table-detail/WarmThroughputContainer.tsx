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

// Wide enough that "Updating" with its icon stays on one line when the other cells wrap
const STATUS_COLUMN_MIN_WIDTH_PX = 120;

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

/** The table first, then each global index; local indexes share the table's warm throughput. */
function warmThroughputRows(table: TableDetail): WarmThroughputRow[] {
  const tableRow: WarmThroughputRow[] = table.warmThroughput
    ? [{ name: table.name, type: 'Table', warmThroughput: table.warmThroughput }]
    : [];
  const indexRows = table.indexes.flatMap((index) =>
    index.kind === 'GSI' && index.warmThroughput
      ? [{ name: index.name, type: 'Global secondary index', warmThroughput: index.warmThroughput }]
      : [],
  );
  return [...tableRow, ...indexRows];
}

/** Built from the captured description and columns; the values come from DescribeTable. */
export function WarmThroughputContainer({ table }: { table: TableDetail }) {
  const followLink = useFollowLink();
  const rows = warmThroughputRows(table);

  return (
    <Table
      variant="container"
      // Index names and "Global secondary index" are long; wrapping keeps every column visible
      wrapLines
      items={rows}
      trackBy={(row) => `${row.type}:${row.name}`}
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
          minWidth: STATUS_COLUMN_MIN_WIDTH_PX,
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
