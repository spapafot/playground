import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { RdsStatusIndicator } from '../components/RdsStatusIndicator';
import { RdsTags } from '../components/RdsTags';
import { formatEngine, formatPort, formatStorage } from '../rds-format';
import { type DatabaseKind, rdsPaths } from '../rds-paths';
import { useDbClusters, useDbInstances } from '../rds-queries';
import {
  databaseNoun,
  formatEncryption,
  formatProgress,
  formatSnapshotType,
  formatValue,
} from './backups-format';
import { useSnapshot } from './backups-queries';
import type { Snapshot } from './backups-types';
import { SnapshotActionsMenu } from './components/SnapshotActionsMenu';

const DETAIL_COLUMNS = 3;
const THROUGHPUT_UNIT = 'MiBps';

function useDatabaseExists(snapshot: Snapshot): boolean {
  const { data: instances } = useDbInstances();
  const { data: clusters } = useDbClusters();
  const databases = snapshot.kind === 'instance' ? instances : clusters;
  return (databases ?? []).some((database) => database.id === snapshot.databaseId);
}

function SourceDatabase({ snapshot }: { snapshot: Snapshot }) {
  const exists = useDatabaseExists(snapshot);
  if (!snapshot.databaseId) return <>{EMPTY_VALUE}</>;
  if (!exists) return <>{snapshot.databaseId}</>;
  return (
    <RouterLink href={rdsPaths.database(snapshot.kind, snapshot.databaseId)}>
      {snapshot.databaseId}
    </RouterLink>
  );
}

function storageAndSecurity(snapshot: Snapshot): KeyValuePairsProps.Pair[] {
  const security: KeyValuePairsProps.Pair[] = [
    { label: 'VPC', value: formatValue(snapshot.vpcId) },
    { label: 'Encryption', value: formatEncryption(snapshot.encrypted) },
    { label: 'AWS KMS key', value: formatValue(snapshot.kmsKeyId) },
    {
      label: 'IAM DB authentication',
      value: snapshot.iamDatabaseAuthenticationEnabled ? 'Enabled' : 'Not enabled',
    },
  ];
  if (snapshot.kind === 'cluster') {
    return [
      {
        label: 'Availability Zones',
        value: snapshot.availabilityZones.join(', ') || EMPTY_VALUE,
      },
      ...security,
    ];
  }
  return [
    { label: 'Storage', value: formatStorage(snapshot.allocatedStorage) },
    { label: 'Storage type', value: formatValue(snapshot.storageType) },
    {
      label: 'Storage throughput',
      value:
        snapshot.storageThroughput === null
          ? EMPTY_VALUE
          : `${snapshot.storageThroughput} ${THROUGHPUT_UNIT}`,
    },
    { label: 'Port', value: formatPort(snapshot.port) },
    { label: 'Availability Zone', value: formatValue(snapshot.availabilityZone) },
    ...security,
    { label: 'Option group', value: formatValue(snapshot.optionGroupName) },
  ];
}

function SnapshotDetails({ snapshot }: { snapshot: Snapshot }) {
  const noun = databaseNoun(snapshot.kind);
  const groups: KeyValuePairsProps.Group[] = [
    {
      type: 'group',
      items: [
        { label: 'Snapshot name', value: snapshot.id },
        {
          label: 'Amazon Resource Name (ARN)',
          value: <CopyableValue label="ARN" value={snapshot.arn} />,
        },
        { label: 'Status', value: <RdsStatusIndicator status={snapshot.status} /> },
        { label: 'Progress', value: formatProgress(snapshot) },
        { label: 'Snapshot type', value: formatSnapshotType(snapshot.snapshotType) },
        { label: 'Snapshot creation time', value: formatDateTime(snapshot.createTime) },
        ...(snapshot.sourceSnapshot
          ? [{ label: 'Source snapshot', value: snapshot.sourceSnapshot }]
          : []),
      ],
    },
    {
      type: 'group',
      items: [
        { label: noun, value: <SourceDatabase snapshot={snapshot} /> },
        { label: `${noun} created time`, value: formatDateTime(snapshot.databaseCreateTime) },
        { label: 'Engine', value: formatEngine(snapshot.engine) },
        { label: 'Engine version', value: formatValue(snapshot.engineVersion) },
        ...(snapshot.kind === 'cluster'
          ? [{ label: 'Engine mode', value: formatValue(snapshot.engineMode) }]
          : []),
        { label: 'License model', value: formatValue(snapshot.licenseModel) },
        { label: 'Master username', value: formatValue(snapshot.masterUsername) },
      ],
    },
    { type: 'group', items: storageAndSecurity(snapshot) },
  ];

  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <KeyValuePairs columns={DETAIL_COLUMNS} items={groups} />
    </Container>
  );
}

/** A DB snapshot's or DB cluster snapshot's page, built without a capture. */
export function SnapshotDetailsPage({ kind }: { kind: DatabaseKind }) {
  const navigate = useNavigate();
  const { id = '' } = useParams();
  const { data: snapshot, error, isPending, refetch } = useSnapshot(kind, id);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Snapshot not found"
        message={`The snapshot ${id} does not exist.`}
        backHref={rdsPaths.snapshots}
        backText="View snapshots"
      />
    );
  }
  if (error || isPending) {
    return (
      <ContentLayout header={<Header variant="h1">{id}</Header>}>
        {error ? (
          <ResourceErrorAlert
            error={error}
            resourceLabel="snapshot"
            onRetry={() => void refetch()}
          />
        ) : (
          <LoadingState text="Loading snapshot" />
        )}
      </ContentLayout>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SnapshotActionsMenu
              selected={[snapshot]}
              onDeleted={() => navigate(rdsPaths.snapshots)}
            />
          }
        >
          {snapshot.id}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <SnapshotDetails snapshot={snapshot} />
        <RdsTags
          resourceArn={snapshot.arn}
          resourceName={snapshot.id}
          emptyDescription="This snapshot has no tags."
        />
      </SpaceBetween>
    </ContentLayout>
  );
}
