import Alert from '@cloudscape-design/components/alert';
import Autosuggest from '@cloudscape-design/components/autosuggest';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { formatEngine } from '../../rds-format';
import { rdsPaths } from '../../rds-paths';
import type { DbCluster } from '../../rds-types';
import { connectionsApi } from '../connections-api';
import { useCreateCredentials, useQueryEditorSecrets } from '../connections-queries';
import type { Secret } from '../connections-types';

const NEW_CREDENTIALS = 'new';
const SECRET_ARN = 'arn';
const CREDENTIALS_PREFIX = 'rds-db-credentials';
const CONNECTION_CHECK_SQL = 'select 1';

/** What the editor runs statements with once connected. */
export interface QueryEditorConnection {
  cluster: DbCluster;
  secretArn: string;
  database: string;
}

/** The username of a secret the query editor stored for this cluster, or null for any other. */
export function storedCredentialsUsername(secret: Secret, cluster: DbCluster): string | null {
  const [prefix, resourceId, username] = secret.name.split('/');
  if (prefix !== CREDENTIALS_PREFIX || resourceId !== cluster.resourceId || !username) {
    return null;
  }
  return username;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'The connection failed.';
}

interface NoDatabasesDialogProps {
  onDismiss: () => void;
}

/** Captured: shown while no Aurora cluster has the Data API enabled. */
function NoDatabasesDialog({ onDismiss }: NoDatabasesDialogProps) {
  const navigate = useNavigate();
  return (
    <Modal
      visible
      onDismiss={onDismiss}
      header="No databases that support query editor"
      closeAriaLabel="Close"
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => navigate(rdsPaths.createDatabase)}>
              Create database
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="s">
        <Box variant="p">
          Currently, query editor only supports Aurora Serverless databases. Only Aurora Serverless
          database that you have access to will be displayed.
        </Box>
        <Box variant="p">
          To use the query editor for a database, the database must have the Data API enabled.
        </Box>
      </SpaceBetween>
    </Modal>
  );
}

interface ConnectDialogProps {
  /** The Aurora clusters with the Data API enabled. */
  clusters: readonly DbCluster[];
  current: QueryEditorConnection | null;
  onDismiss: () => void;
  onConnected: (connection: QueryEditorConnection) => void;
}

/** "Connect to database" (built without a capture, from the AWS documentation). */
export function ConnectDialog({ clusters, current, onDismiss, onConnected }: ConnectDialogProps) {
  const [clusterId, setClusterId] = useState(current?.cluster.id ?? clusters[0]?.id ?? '');
  const cluster = clusters.find((candidate) => candidate.id === clusterId) ?? null;
  const [credentials, setCredentials] = useState<string>(NEW_CREDENTIALS);
  const [username, setUsername] = useState(cluster?.masterUsername ?? '');
  const [password, setPassword] = useState('');
  const [secretArn, setSecretArn] = useState('');
  const [database, setDatabase] = useState(current?.database ?? '');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const secrets = useQueryEditorSecrets(clusters.length > 0);
  const createCredentials = useCreateCredentials();

  if (clusters.length === 0) return <NoDatabasesDialog onDismiss={onDismiss} />;

  const storedCredentials = cluster
    ? (secrets.data ?? []).flatMap((secret) => {
        const storedUsername = storedCredentialsUsername(secret, cluster);
        return storedUsername ? [{ secret, username: storedUsername }] : [];
      })
    : [];
  const managedSecretArn = cluster?.masterUserSecret?.arn ?? null;
  const secretOptions = [...(secrets.data ?? [])]
    .sort(
      (left, right) =>
        Number(right.arn === managedSecretArn) - Number(left.arn === managedSecretArn),
    )
    .map((secret) => ({
      value: secret.arn,
      label: secret.arn,
      description: secret.name,
      tags: secret.arn === managedSecretArn ? ['Managed by RDS'] : undefined,
    }));
  const usernameOptions: SelectProps.Option[] = [
    { value: NEW_CREDENTIALS, label: 'Add new database credentials' },
    { value: SECRET_ARN, label: 'Connect with a Secrets Manager ARN' },
    ...storedCredentials.map(({ secret, username: storedUsername }) => ({
      value: secret.arn,
      label: storedUsername,
      description: secret.name,
    })),
  ];
  const selectedUsername =
    usernameOptions.find((option) => option.value === credentials) ?? usernameOptions[0] ?? null;

  const errors = {
    cluster: cluster ? null : 'Choose a database.',
    username: credentials === NEW_CREDENTIALS && !username.trim() ? 'Enter a username.' : null,
    password: credentials === NEW_CREDENTIALS && !password ? 'Enter a password.' : null,
    secretArn:
      credentials === SECRET_ARN && !secretArn.trim().startsWith('arn:')
        ? 'Enter the ARN of a Secrets Manager secret.'
        : null,
  };
  const shown = (error: string | null) => (hasSubmitted ? error : null);

  function chooseCluster(id: string): void {
    const next = clusters.find((candidate) => candidate.id === id);
    setClusterId(id);
    setCredentials(NEW_CREDENTIALS);
    setUsername(next?.masterUsername ?? '');
  }

  async function resolveSecretArn(chosen: DbCluster): Promise<string> {
    if (credentials === NEW_CREDENTIALS) {
      const secret = await createCredentials.mutateAsync({
        clusterId: chosen.id,
        username: username.trim(),
        password,
      });
      // Later connections offer the stored credentials instead of creating them again
      setCredentials(secret.arn);
      return secret.arn;
    }
    return credentials === SECRET_ARN ? secretArn.trim() : credentials;
  }

  async function connect(): Promise<void> {
    setHasSubmitted(true);
    if (!cluster || Object.values(errors).some((error) => error !== null)) return;
    setIsConnecting(true);
    setConnectError(null);
    try {
      const resolvedArn = await resolveSecretArn(cluster);
      const trimmedDatabase = database.trim();
      await connectionsApi.runStatement({
        clusterArn: cluster.arn,
        secretArn: resolvedArn,
        database: trimmedDatabase || undefined,
        sql: CONNECTION_CHECK_SQL,
      });
      onConnected({ cluster, secretArn: resolvedArn, database: trimmedDatabase });
    } catch (error) {
      setConnectError(errorMessage(error));
    } finally {
      setIsConnecting(false);
    }
  }

  return (
    <Modal
      visible
      onDismiss={onDismiss}
      header="Connect to database"
      closeAriaLabel="Close"
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={isConnecting} onClick={() => void connect()}>
                Connect to database
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Database instance or cluster" errorText={shown(errors.cluster)}>
          <Select
            selectedOption={
              cluster
                ? {
                    value: cluster.id,
                    label: cluster.id,
                    description: formatEngine(cluster.engine),
                  }
                : null
            }
            placeholder="Choose a database"
            options={clusters.map((candidate) => ({
              value: candidate.id,
              label: candidate.id,
              description: formatEngine(candidate.engine),
            }))}
            onChange={({ detail }) => chooseCluster(detail.selectedOption.value ?? '')}
          />
        </FormField>
        <FormField label="Database username">
          <Select
            selectedOption={selectedUsername}
            options={usernameOptions}
            statusType={secrets.isPending ? 'loading' : 'finished'}
            loadingText="Loading credentials"
            onChange={({ detail }) =>
              setCredentials(detail.selectedOption.value ?? NEW_CREDENTIALS)
            }
          />
        </FormField>
        {credentials === NEW_CREDENTIALS && (
          <SpaceBetween size="l">
            <FormField label="Enter database username" errorText={shown(errors.username)}>
              <Input value={username} onChange={({ detail }) => setUsername(detail.value)} />
            </FormField>
            <FormField label="Enter database password" errorText={shown(errors.password)}>
              <Input
                type="password"
                value={password}
                onChange={({ detail }) => setPassword(detail.value)}
              />
            </FormField>
          </SpaceBetween>
        )}
        {credentials === SECRET_ARN && (
          <FormField label="Secrets manager ARN" errorText={shown(errors.secretArn)}>
            <Autosuggest
              value={secretArn}
              options={secretOptions}
              placeholder="arn:aws:secretsmanager:..."
              enteredTextLabel={(value) => `Use: "${value}"`}
              statusType={secrets.isPending ? 'loading' : 'finished'}
              loadingText="Loading secrets"
              empty="No secrets"
              filteringType="auto"
              onChange={({ detail }) => setSecretArn(detail.value)}
            />
          </FormField>
        )}
        <FormField
          label="Enter the name of the database"
          constraintText="Leave empty to use the default database."
        >
          <Input value={database} onChange={({ detail }) => setDatabase(detail.value)} />
        </FormField>
        {connectError && (
          <Alert type="error" header="Could not connect to the database">
            {connectError}
          </Alert>
        )}
      </SpaceBetween>
    </Modal>
  );
}
