import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { formatDetailDate, formatValue, MISSING_VALUE } from '../ec2-format';
import { lockStateLabel, storageTierLabel, tieringStatusLabel } from './snapshot-format';
import { FastSnapshotRestoreModal, SnapshotLockModal } from './SnapshotSettingsModals';
import {
  useFastSnapshotRestores,
  useSnapshotLock,
  useSnapshotPermissions,
} from './snapshots-queries';
import { snapshotPermissionsPath } from './snapshots-routes';
import type { SnapshotPermissions, SnapshotSummary } from './snapshots-types';

const LOCK_COLUMNS = 4;
const TIER_COLUMNS = 3;

function sharingText(permissions: SnapshotPermissions | undefined): string {
  if (!permissions) return MISSING_VALUE;
  if (permissions.public) return 'Public';
  return permissions.accountIds.length > 0 ? 'Private, shared with accounts' : 'Private';
}

function lockDurationText(days: number | null | undefined): string {
  if (!days) return MISSING_VALUE;
  return days === 1 ? '1 day' : `${days} days`;
}

/** Permissions, fast snapshot restore and lock of an own snapshot. */
export function SnapshotSettingsTab({ snapshot }: { snapshot: SnapshotSummary }) {
  const navigate = useNavigate();
  const permissions = useSnapshotPermissions(snapshot.snapshotId);
  const restores = useFastSnapshotRestores(snapshot.snapshotId);
  const lock = useSnapshotLock(snapshot.snapshotId);
  const [openModal, setOpenModal] = useState<'fast-restore' | 'lock' | null>(null);
  const error = permissions.error ?? restores.error ?? lock.error;

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="snapshot settings"
        onRetry={() =>
          void Promise.all([permissions.refetch(), restores.refetch(), lock.refetch()])
        }
      />
    );
  }
  return (
    <>
      <SpaceBetween size="l">
        <Container
          header={
            <Header
              variant="h2"
              actions={
                <Button onClick={() => navigate(snapshotPermissionsPath(snapshot.snapshotId))}>
                  Modify permissions
                </Button>
              }
            >
              Permissions
            </Header>
          }
        >
          <KeyValuePairs
            columns={2}
            items={[
              { label: 'Sharing', value: sharingText(permissions.data) },
              {
                label: 'Shared accounts',
                value: permissions.data?.accountIds.join(', ') || MISSING_VALUE,
              },
            ]}
          />
        </Container>
        <Container
          header={
            <Header
              variant="h2"
              actions={
                <Button onClick={() => setOpenModal('fast-restore')}>
                  Manage fast snapshot restore
                </Button>
              }
            >
              Fast snapshot restore
            </Header>
          }
        >
          {restores.data && restores.data.length > 0 ? (
            <KeyValuePairs
              columns={LOCK_COLUMNS}
              items={restores.data.map((restore) => ({
                label: restore.availabilityZone,
                value: <Ec2StateIndicator state={restore.state} />,
              }))}
            />
          ) : (
            <Box>Fast snapshot restore is not enabled in any Availability Zone.</Box>
          )}
        </Container>
        <Container
          header={
            <Header
              variant="h2"
              actions={<Button onClick={() => setOpenModal('lock')}>Manage snapshot lock</Button>}
            >
              Snapshot lock
            </Header>
          }
        >
          <KeyValuePairs
            columns={LOCK_COLUMNS}
            items={[
              { label: 'Lock state', value: lockStateLabel(lock.data) },
              {
                label: 'Lock duration',
                value: lockDurationText(lock.data?.durationDays),
              },
              {
                label: 'Cooling-off period ends on',
                value: formatDetailDate(lock.data?.coolOffExpiresOn),
              },
              { label: 'Lock expires on', value: formatDetailDate(lock.data?.expiresOn) },
            ]}
          />
        </Container>
      </SpaceBetween>
      {openModal === 'fast-restore' && (
        <FastSnapshotRestoreModal snapshot={snapshot} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal === 'lock' && (
        <SnapshotLockModal snapshot={snapshot} onDismiss={() => setOpenModal(null)} />
      )}
    </>
  );
}

/** The storage tier and the last move between the tiers. */
export function StorageTierDetails({ snapshot }: { snapshot: SnapshotSummary }) {
  const { tiering } = snapshot;
  return (
    <KeyValuePairs
      columns={TIER_COLUMNS}
      items={[
        { label: 'Storage tier', value: storageTierLabel(snapshot.storageTier) },
        { label: 'Last tiering operation status', value: tieringStatusLabel(tiering?.status) },
        {
          label: 'Tiering progress',
          value: tiering?.progress == null ? MISSING_VALUE : `${tiering.progress}%`,
        },
        { label: 'Tiering started on', value: formatDetailDate(tiering?.startTime) },
        { label: 'Archived on', value: formatDetailDate(tiering?.archivalCompleteTime) },
        { label: 'Temporary restore ends on', value: formatDetailDate(tiering?.restoreExpiryTime) },
        { label: 'Status details', value: formatValue(tiering?.statusDetail) },
      ]}
    />
  );
}
