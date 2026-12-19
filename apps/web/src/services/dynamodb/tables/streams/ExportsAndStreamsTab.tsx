import SpaceBetween from '@cloudscape-design/components/space-between';

import { ExportsTable } from '../../exports/ExportsTable';
import type { TableDetail } from '../../dynamodb-types';
import { KinesisContainer } from './KinesisContainer';
import { StreamContainer } from './StreamContainer';
import { TriggersContainer } from './TriggersContainer';

/** Built without a capture: exports, the DynamoDB stream, its triggers and Kinesis streaming. */
export function ExportsAndStreamsTab({ table }: { table: TableDetail }) {
  return (
    <SpaceBetween size="l">
      <ExportsTable tableName={table.name} variant="container" />
      <KinesisContainer table={table} />
      <StreamContainer table={table} />
      <TriggersContainer table={table} />
    </SpaceBetween>
  );
}
