import Alert from '@cloudscape-design/components/alert';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import { type ReactNode, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { useMigrateSnapshot } from '../create/create-queries';
import { LoadedResource } from '../create/LoadedResource';
import { NewClusterForm, type NewClusterSubmission } from '../create/NewClusterForm';
import { formFromMigratedSnapshot, toRestoreClusterSettings } from '../create/restore-requests';
import { formatEngine } from '../rds-format';
import { rdsPaths } from '../rds-paths';
import { useEngineVersions } from '../rds-queries';
import type { EngineVersion, ServedEngine } from '../rds-types';
import { formatValue } from './backups-format';
import { useSnapshot } from './backups-queries';
import type { Snapshot } from './backups-types';
import { SnapshotEncryptionContainer } from './components/SnapshotEncryptionContainer';
import { auroraEngineOf, migrationTargets, preferredTarget } from './migration-targets';
import { useSnapshotEncryption } from './use-snapshot-encryption';

const PAGE_TITLE = 'Migrate database';

function MigrationNote({ children }: { children: ReactNode }) {
  return (
    <ContentLayout header={<Header variant="h1">{PAGE_TITLE}</Header>}>{children}</ContentLayout>
  );
}

function versionDescription({ engine, engineVersion }: Snapshot): string {
  return engine === 'mysql'
    ? `Choose a version that is compatible with MySQL ${engineVersion} or later.`
    : 'The major version of the snapshot, with the same or a later minor version.';
}

interface MigrationFormProps {
  snapshot: Snapshot;
  engine: ServedEngine;
  targets: readonly EngineVersion[];
}

function MigrationForm({ snapshot, engine, targets }: MigrationFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const migrate = useMigrateSnapshot();
  const encryption = useSnapshotEncryption(snapshot);
  const [hasSubmitted, setHasSubmitted] = useState(false);

  function submit({ form, version }: NewClusterSubmission): void {
    setHasSubmitted(true);
    if (encryption.isKeyMissing) return;
    migrate.mutate(
      {
        snapshotId: snapshot.id,
        request: {
          ...toRestoreClusterSettings(form, version),
          id: form.identifier.trim(),
          engineVersion: form.engineVersion,
          kmsKeyId: encryption.requestedKey,
        },
      },
      {
        onSuccess: ({ cluster }) => {
          notify({
            type: 'success',
            content: `Successfully started migrating ${snapshot.id} to DB cluster ${cluster.id}.`,
          });
          navigate(rdsPaths.cluster(cluster.id));
        },
        onError: (error) => reportError(error, `Failed to migrate snapshot ${snapshot.id}`),
      },
    );
  }

  return (
    <NewClusterForm
      title={PAGE_TITLE}
      submitLabel="Migrate"
      initial={formFromMigratedSnapshot(engine, preferredTarget(snapshot, targets)?.version ?? '')}
      source={[
        { label: 'Migrate to DB engine', value: formatEngine(engine) },
        { label: 'DB snapshot', value: snapshot.id },
        { label: 'Snapshot engine', value: formatEngine(snapshot.engine) },
        { label: 'Snapshot engine version', value: formatValue(snapshot.engineVersion) },
        { label: 'Snapshot creation time', value: formatDateTime(snapshot.createTime) },
      ]}
      migration={{
        versions: targets.map(({ version }) => version),
        versionDescription: versionDescription(snapshot),
        encryption: (
          <SnapshotEncryptionContainer
            encryption={encryption}
            description={
              encryption.isFixed
                ? 'A cluster from an encrypted snapshot is always encrypted.'
                : 'Encrypt the storage of the cluster with an AWS KMS key.'
            }
            showsErrors={hasSubmitted}
          />
        ),
      }}
      cancelHref={rdsPaths.snapshot('instance', snapshot.id)}
      isSubmitting={migrate.isPending}
      onSubmit={submit}
    />
  );
}

/** Waits for the Aurora versions, as the form starts with one that takes the snapshot. */
function AuroraMigration({ snapshot, engine }: { snapshot: Snapshot; engine: ServedEngine }) {
  const versions = useEngineVersions(engine);
  if (versions.error) {
    return (
      <MigrationNote>
        <ResourceErrorAlert
          error={versions.error}
          resourceLabel="engine versions"
          onRetry={() => void versions.refetch()}
        />
      </MigrationNote>
    );
  }
  if (!versions.data) return <LoadingState text="Loading engine versions" />;
  const targets = migrationTargets(snapshot, versions.data);
  if (targets.length === 0) {
    return (
      <MigrationNote>
        <Alert type="info">
          There is no version of {formatEngine(engine)} for a snapshot of{' '}
          {formatEngine(snapshot.engine)} {snapshot.engineVersion}.
        </Alert>
      </MigrationNote>
    );
  }
  return <MigrationForm snapshot={snapshot} engine={engine} targets={targets} />;
}

/** "Migrate snapshot" to Aurora, built without a capture from the Aurora User Guide. */
export function MigrateSnapshotPage() {
  const { id = '' } = useParams();
  return (
    <LoadedResource
      query={useSnapshot('instance', id)}
      noun="DB snapshot"
      id={id}
      backHref={rdsPaths.snapshots}
      backText="View snapshots"
    >
      {(snapshot) => {
        const engine = auroraEngineOf(snapshot);
        if (engine) return <AuroraMigration snapshot={snapshot} engine={engine} />;
        return (
          <MigrationNote>
            <Alert type="info">
              Only snapshots of MySQL and PostgreSQL can be migrated to Aurora. {snapshot.id} is a
              snapshot of {formatEngine(snapshot.engine)}.
            </Alert>
          </MigrationNote>
        );
      }}
    </LoadedResource>
  );
}
