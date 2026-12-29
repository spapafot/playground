import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { EMPTY_VALUE } from '../../../config';
import { ChangePasswordModal } from './ChangePasswordModal';
import { engineLabel, toDatabaseEngine } from './databases-format';
import type { DatabaseEndpoint, DatabaseSummary } from './databases-types';
import { PasswordValue } from './PasswordValue';

function copyable(label: string, value: string | null) {
  return value ? <CopyableValue label={label} value={value} /> : EMPTY_VALUE;
}

function ConnectionAlert({ endpoint, engine }: { endpoint: DatabaseEndpoint; engine: string }) {
  const { address, port, emulatorAddress } = endpoint;
  const engineNote = `Its SQL engine is the emulator's own, so some statements can behave differently from ${engine}.`;
  if (endpoint.hasUnknownPort) {
    return (
      <Alert type="warning" header="The port of this database is not known">
        {`The emulator reports the endpoint as ${emulatorAddress}:${port}, but nothing answers there. It serves the database on this machine on one of the ports in its EMULATOR_LISTENER_PORT_RANGE, and doesn't report which one. ${engineNote}`}
      </Alert>
    );
  }
  return (
    <Alert type="info" header="Connecting from this machine">
      {`The emulator reports the endpoint as ${emulatorAddress}:${port} and serves the database on ${address}:${port} on this machine. ${engineNote}`}
    </Alert>
  );
}

/** The Connect tab (built without a capture): the endpoint and the master credentials. */
export function ConnectTab({ database }: { database: DatabaseSummary }) {
  const [isChangingPassword, setChangingPassword] = useState(false);
  const { endpoint } = database;
  const engine = toDatabaseEngine(database.engine) ?? 'mysql';

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            actions={<Button onClick={() => setChangingPassword(true)}>Change password</Button>}
          >
            Connection details
          </Header>
        }
      >
        <KeyValuePairs
          columns={3}
          items={[
            {
              label: 'Endpoint',
              value: copyable('Endpoint', endpoint ? `${endpoint.address}:${endpoint.port}` : null),
            },
            { label: 'Port', value: copyable('Port', endpoint ? String(endpoint.port) : null) },
            { label: 'User name', value: copyable('User name', database.masterUsername) },
            { label: 'Password', value: <PasswordValue databaseName={database.name} /> },
            {
              label: 'Database name',
              value: copyable('Database name', database.masterDatabaseName),
            },
          ]}
        />
      </Container>
      {endpoint && <ConnectionAlert endpoint={endpoint} engine={engineLabel(database.engine)} />}
      {isChangingPassword && (
        <ChangePasswordModal
          databaseName={database.name}
          engine={engine}
          onClose={() => setChangingPassword(false)}
        />
      )}
    </SpaceBetween>
  );
}
