import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { type ReactNode, useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { formatPort } from '../rds-format';
import type { DatabaseKind } from '../rds-paths';
import { useDbCluster, useDbInstance } from '../rds-queries';
import type { Endpoint, MasterUserSecret } from '../rds-types';

/** What Create database remembers for the flash: the password is shown here once only. */
export interface CreatedDatabase {
  kind: DatabaseKind;
  id: string;
  masterUsername: string;
  /** The typed or generated password; null when Secrets Manager keeps it. */
  password: string | null;
}

interface DatabaseState {
  status: string | null;
  endpoint: Endpoint | null;
  secret: MasterUserSecret | null;
}

interface StateProps {
  id: string;
  children: (state: DatabaseState) => ReactNode;
}

function InstanceState({ id, children }: StateProps) {
  const { data } = useDbInstance(id);
  return children({
    status: data?.status ?? null,
    endpoint: data?.endpoint ?? null,
    secret: data?.masterUserSecret ?? null,
  });
}

function ClusterState({ id, children }: StateProps) {
  const { data } = useDbCluster(id);
  return children({
    status: data?.status ?? null,
    endpoint: data?.endpoint ?? null,
    secret: data?.masterUserSecret ?? null,
  });
}

/** The instance or the cluster, polled each second by the shared hooks while it is changing. */
function WithDatabaseState({ kind, ...props }: StateProps & { kind: DatabaseKind }) {
  return kind === 'instance' ? <InstanceState {...props} /> : <ClusterState {...props} />;
}

const MASKED_PASSWORD = '••••••••••••';

function PasswordValue({ password }: { password: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <SpaceBetween size="xxs">
      <CopyableValue label="Master password" value={password}>
        <Box variant="code">{visible ? password : MASKED_PASSWORD}</Box>
      </CopyableValue>
      <Checkbox checked={visible} onChange={({ detail }) => setVisible(detail.checked)}>
        Show password
      </Checkbox>
    </SpaceBetween>
  );
}

interface ModalProps {
  database: CreatedDatabase;
  onDismiss: () => void;
}

function ConnectionDetailsModal({ database, onDismiss }: ModalProps) {
  return (
    <WithDatabaseState kind={database.kind} id={database.id}>
      {(state) => (
        <ConnectionDetailsContent database={database} state={state} onDismiss={onDismiss} />
      )}
    </WithDatabaseState>
  );
}

function ConnectionDetailsContent({
  database,
  state,
  onDismiss,
}: ModalProps & { state: DatabaseState }) {
  const endpoint = state.endpoint;
  const pending = <StatusIndicator type="in-progress">Creating</StatusIndicator>;
  const items = [
    { label: 'Master username', value: database.masterUsername },
    database.password === null
      ? {
          label: 'Master credentials ARN',
          value: state.secret ? (
            <CopyableValue label="Master credentials ARN" value={state.secret.arn} />
          ) : (
            pending
          ),
        }
      : { label: 'Master password', value: <PasswordValue password={database.password} /> },
    {
      label: 'Endpoint',
      value: endpoint ? <CopyableValue label="Endpoint" value={endpoint.address} /> : pending,
    },
    {
      label: 'Port',
      value:
        endpoint?.port !== null && endpoint?.port !== undefined ? (
          <CopyableValue label="Port" value={formatPort(endpoint.port)} />
        ) : (
          pending
        ),
    },
  ];
  return (
    <Modal
      visible
      onDismiss={onDismiss}
      header={`Connection details to your database ${database.id}`}
      footer={
        <Box float="right">
          <Button variant="primary" onClick={onDismiss}>
            Close
          </Button>
        </Box>
      }
    >
      <SpaceBetween size="l">
        {database.password !== null && (
          <Alert type="info">
            This is the only time you will be able to view this password. Copy and save the password
            for your reference, otherwise you will have to modify your database to change the
            password.
          </Alert>
        )}
        <KeyValuePairs columns={1} items={items} />
      </SpaceBetween>
    </Modal>
  );
}

/** The flash's "View connection details" button and its modal. */
export function ConnectionDetailsAction({ database }: { database: CreatedDatabase }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>View connection details</Button>
      {open && <ConnectionDetailsModal database={database} onDismiss={() => setOpen(false)} />}
    </>
  );
}

/** "Creating database <id>" until it is available, then "Successfully created database <id>". */
export function CreateFlashHeader({ kind, id }: { kind: DatabaseKind; id: string }) {
  return (
    <WithDatabaseState kind={kind} id={id}>
      {(state) =>
        state.status === 'available' ? (
          <>Successfully created database {id}</>
        ) : (
          <>Creating database {id}</>
        )
      }
    </WithDatabaseState>
  );
}
