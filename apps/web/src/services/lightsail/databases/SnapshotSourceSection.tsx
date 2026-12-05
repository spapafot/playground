import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { EMPTY_VALUE } from '../../../config';
import { formatStorage } from '../lightsail-format';
import { formatEngine } from './databases-format';
import type { DatabaseSnapshotSummary } from './databases-types';

/**
 * Stands in for "Pick your database" and "Optional" when the form creates a database from a
 * snapshot (built without a capture): the copy keeps the snapshot's engine and credentials.
 */
export function SnapshotSourceSection({ snapshot }: { snapshot: DatabaseSnapshotSummary }) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="The new database keeps the engine, user name, password and master database name of the snapshot."
        >
          Database snapshot
        </Header>
      }
    >
      <KeyValuePairs
        columns={4}
        items={[
          { label: 'Snapshot name', value: snapshot.name },
          { label: 'Engine', value: formatEngine(snapshot.engine, snapshot.engineVersion) },
          { label: 'Source database', value: snapshot.fromDatabaseName ?? EMPTY_VALUE },
          {
            label: 'Size',
            value: snapshot.sizeInGb === null ? EMPTY_VALUE : formatStorage(snapshot.sizeInGb),
          },
        ]}
      />
    </Container>
  );
}
