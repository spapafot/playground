import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { SNAPSHOT_NAME_CONSTRAINT, validateSnapshotName } from '../databases/actions/snapshot-name';
import { formatEngine } from '../rds-format';
import { type DatabaseKind, rdsPaths } from '../rds-paths';
import { useDbClusters, useDbInstances } from '../rds-queries';
import { databaseNoun } from './backups-format';
import { useCreateSnapshot } from './backups-queries';

interface DatabaseOption {
  id: string;
  engine: string;
}

/** The kind and database that rdsPaths.takeSnapshotOf put in the query string. */
function readPreselection(searchParams: URLSearchParams): { kind: DatabaseKind; id: string } {
  const clusterId = searchParams.get('cluster');
  if (clusterId) return { kind: 'cluster', id: clusterId };
  return { kind: 'instance', id: searchParams.get('instance') ?? '' };
}

interface AvailableDatabases {
  options: DatabaseOption[];
  isLoading: boolean;
  hasError: boolean;
}

function noneAvailable(databases: AvailableDatabases): boolean {
  return !databases.isLoading && !databases.hasError && databases.options.length === 0;
}

/** Only available databases can be snapshotted; Aurora members are snapshotted as a cluster. */
function useAvailableDatabases(): Record<DatabaseKind, AvailableDatabases> {
  const instances = useDbInstances();
  const clusters = useDbClusters();
  return {
    instance: {
      options: (instances.data ?? [])
        .filter((instance) => instance.status === 'available' && instance.clusterId === null)
        .map(({ id, engine }) => ({ id, engine })),
      isLoading: instances.isPending,
      hasError: instances.isError,
    },
    cluster: {
      options: (clusters.data ?? [])
        .filter((cluster) => cluster.status === 'available')
        .map(({ id, engine }) => ({ id, engine })),
      isLoading: clusters.isPending,
      hasError: clusters.isError,
    },
  };
}

const NO_DATABASE_MESSAGES: Record<DatabaseKind, string> = {
  instance: "You don't appear to have any available DB Instances.",
  cluster: "You don't appear to have any available DB Clusters.",
};

/** Take snapshot: captured without a database; the fields follow the console's conventions. */
export function TakeSnapshotPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createSnapshot = useCreateSnapshot();
  const preselection = readPreselection(searchParams);
  const [kind, setKind] = useState<DatabaseKind>(preselection.kind);
  const [databaseId, setDatabaseId] = useState(preselection.id);
  const [snapshotName, setSnapshotName] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const available = useAvailableDatabases();
  const databases = available[kind];
  const noun = databaseNoun(kind);
  const selected = databases.options.find((option) => option.id === databaseId) ?? null;
  const databaseError = hasSubmitted && !selected ? `Choose a ${noun}.` : null;
  const nameError = hasSubmitted ? validateSnapshotName(snapshotName) : null;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!selected || validateSnapshotName(snapshotName) !== null) return;
    const name = snapshotName.trim();
    createSnapshot.mutate(
      { kind, databaseId: selected.id, snapshotId: name },
      {
        onSuccess: (snapshot) => {
          notify({
            type: 'success',
            content: `Successfully started creating snapshot ${snapshot.id || name}.`,
          });
          navigate(rdsPaths.snapshots);
        },
        onError: (error) => reportError(error, `Failed to create snapshot ${name}`),
      },
    );
  }

  const noDatabases = noneAvailable(databases);
  // As captured: with no database of either kind the container holds only the message
  const noDatabaseAtAll = noneAvailable(available.instance) && noneAvailable(available.cluster);

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Take DB Snapshot</Header>}
        actions={
          <FormActions
            submitLabel="Take snapshot"
            isSubmitting={createSnapshot.isPending}
            onCancel={() => navigate(rdsPaths.snapshots)}
          />
        }
      >
        <Container
          header={
            <Header
              variant="h2"
              description="To take a DB Snapshot, choose a database and name your DB Snapshot."
            >
              Preferences
            </Header>
          }
        >
          {noDatabaseAtAll ? (
            <Box>{NO_DATABASE_MESSAGES.instance}</Box>
          ) : (
            <SpaceBetween size="l">
              <FormField label="Snapshot type">
                <RadioGroup
                  ariaLabel="Snapshot type"
                  value={kind}
                  onChange={({ detail }) => {
                    setKind(detail.value as DatabaseKind);
                    setDatabaseId('');
                  }}
                  items={[
                    { value: 'instance', label: 'DB instance' },
                    { value: 'cluster', label: 'DB cluster' },
                  ]}
                />
              </FormField>
              {noDatabases ? (
                <Box>{NO_DATABASE_MESSAGES[kind]}</Box>
              ) : (
                <FormField label={noun} errorText={databaseError}>
                  <Select
                    ariaLabel={noun}
                    selectedOption={
                      selected
                        ? {
                            value: selected.id,
                            label: selected.id,
                            description: formatEngine(selected.engine),
                          }
                        : null
                    }
                    onChange={({ detail }) => setDatabaseId(detail.selectedOption.value ?? '')}
                    options={databases.options.map((option) => ({
                      value: option.id,
                      label: option.id,
                      description: formatEngine(option.engine),
                    }))}
                    placeholder={`Choose a ${noun}`}
                    statusType={
                      databases.isLoading ? 'loading' : databases.hasError ? 'error' : 'finished'
                    }
                    loadingText="Loading databases"
                    errorText="The databases could not be loaded."
                    filteringType="auto"
                  />
                </FormField>
              )}
              {!noDatabases && (
                <FormField
                  label="Snapshot name"
                  description="Identifier for the DB Snapshot."
                  constraintText={SNAPSHOT_NAME_CONSTRAINT}
                  errorText={nameError}
                >
                  <Input
                    value={snapshotName}
                    onChange={({ detail }) => setSnapshotName(detail.value)}
                    ariaLabel="Snapshot name"
                  />
                </FormField>
              )}
            </SpaceBetween>
          )}
        </Container>
      </Form>
    </form>
  );
}
