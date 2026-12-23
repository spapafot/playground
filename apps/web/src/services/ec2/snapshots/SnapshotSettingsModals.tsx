import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { DateTimeField } from '../../../components/DateTimeField';
import { EMPTY_DATE_TIME, isDateTimeComplete, utcToIso } from '../../../components/date-time-value';
import { LoadingState } from '../../../components/LoadingState';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { FormModal } from '../components/FormModal';
import { formatDetailDate } from '../ec2-format';
import { useAvailabilityZones } from '../shared/network-queries';
import { resourceTitle } from '../volumes/volume-format';
import { canUnlock, lockStateLabel } from './snapshot-format';
import { snapshotsApi } from './snapshots-api';
import {
  useFastSnapshotRestores,
  useSnapshotLock,
  useSnapshotSettingMutation,
} from './snapshots-queries';
import type {
  FastRestoreChanges,
  FastSnapshotRestore,
  LockSnapshotInput,
  SnapshotLock,
  SnapshotLockMode,
  SnapshotSummary,
} from './snapshots-types';
import { isWholeNumberIn } from '../shared/whole-number';

// The limits of LockSnapshot and RestoreSnapshotTier
const MAX_LOCK_DAYS = 36_500;
const MAX_COOL_OFF_HOURS = 72;
const MAX_TEMPORARY_RESTORE_DAYS = 180;
const DEFAULT_TEMPORARY_RESTORE_DAYS = 1;
const SUMMARY_COLUMNS = 2;
const ACTIVE_RESTORE_STATES = new Set(['enabling', 'optimizing', 'enabled']);

interface SnapshotModalProps {
  snapshot: SnapshotSummary;
  onDismiss: () => void;
}

function ModalLoading({
  header,
  error,
  onDismiss,
}: {
  header: string;
  error: ApiError | null;
  onDismiss: () => void;
}) {
  return (
    <FormModal header={header} saving={!error} onSave={onDismiss} onDismiss={onDismiss}>
      {error ? <Alert type="error">{error.message}</Alert> : <LoadingState text="Loading" />}
    </FormModal>
  );
}

function LockForm({
  snapshot,
  lock,
  onDismiss,
}: SnapshotModalProps & { lock: SnapshotLock | null }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const save = useSnapshotSettingMutation((input: LockSnapshotInput) =>
    snapshotsApi.lockSnapshot(snapshot.snapshotId, input),
  );
  const unlock = useSnapshotSettingMutation(() => snapshotsApi.unlockSnapshot(snapshot.snapshotId));
  const isFinal = lock?.state === 'compliance';
  const isLocked = lock !== null && lock.state !== 'expired';
  const [mode, setMode] = useState<SnapshotLockMode>(
    lock?.state?.startsWith('compliance') ? 'compliance' : 'governance',
  );
  const [endsBy, setEndsBy] = useState<'duration' | 'date'>('duration');
  const [days, setDays] = useState(lock?.durationDays ? String(lock.durationDays) : '');
  const [expiration, setExpiration] = useState(EMPTY_DATE_TIME);
  const [coolOffHours, setCoolOffHours] = useState('');
  const [isAcknowledged, setIsAcknowledged] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const daysError =
    endsBy === 'duration' && !isWholeNumberIn(days, 1, MAX_LOCK_DAYS)
      ? `Enter a whole number of days from 1 to ${MAX_LOCK_DAYS}.`
      : undefined;
  const expirationError =
    endsBy === 'date' &&
    (!isDateTimeComplete(expiration) || Date.parse(utcToIso(expiration)) <= Date.now())
      ? 'Enter a date and time in the future.'
      : undefined;
  const coolOffError =
    mode === 'compliance' &&
    coolOffHours !== '' &&
    !isWholeNumberIn(coolOffHours, 1, MAX_COOL_OFF_HOURS)
      ? `Enter a whole number of hours from 1 to ${MAX_COOL_OFF_HOURS}, or leave the field empty.`
      : undefined;
  const acknowledgeError =
    mode === 'compliance' && !isAcknowledged ? 'Confirm that you understand this.' : undefined;
  const shown = (error: string | undefined) => (isSubmitted ? error : undefined);

  function submit(): void {
    setIsSubmitted(true);
    if (daysError || expirationError || coolOffError || acknowledgeError) return;
    save.mutate(
      {
        mode,
        durationDays: endsBy === 'duration' ? Number(days) : undefined,
        expirationDate: endsBy === 'date' ? utcToIso(expiration) : undefined,
        coolOffHours:
          mode === 'compliance' && !isFinal && coolOffHours !== ''
            ? Number(coolOffHours)
            : undefined,
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully locked ${snapshot.snapshotId}.` });
          onDismiss();
        },
        onError: (error) => reportError(error, `Failed to lock snapshot ${snapshot.snapshotId}`),
      },
    );
  }

  function removeLock(): void {
    unlock.mutate(undefined, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully unlocked ${snapshot.snapshotId}.` });
        onDismiss();
      },
      onError: (error) => reportError(error, `Failed to unlock snapshot ${snapshot.snapshotId}`),
    });
  }

  return (
    <FormModal
      header="Manage snapshot lock"
      saveLabel={isLocked ? 'Save lock settings' : 'Lock snapshot'}
      saving={save.isPending}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <Box variant="p">
          A lock keeps {resourceTitle(snapshot.snapshotId, snapshot.name)} from being deleted until
          the lock expires.
        </Box>
        {isLocked && (
          <KeyValuePairs
            columns={SUMMARY_COLUMNS}
            items={[
              { label: 'Lock state', value: lockStateLabel(lock) },
              { label: 'Lock expires on', value: formatDetailDate(lock.expiresOn) },
            ]}
          />
        )}
        {isLocked && canUnlock(lock) && (
          <Button loading={unlock.isPending} onClick={removeLock}>
            Unlock snapshot
          </Button>
        )}
        {isFinal && (
          <Alert type="info">
            The cooling-off period is over, so the lock can only be made longer.
          </Alert>
        )}
        <FormField label="Lock mode">
          <RadioGroup
            ariaLabel="Lock mode"
            value={mode}
            items={[
              {
                value: 'governance',
                label: 'Governance mode',
                description: 'Users with the right permissions can change or remove the lock.',
                disabled: isFinal,
              },
              {
                value: 'compliance',
                label: 'Compliance mode',
                description:
                  'Nobody can remove the lock or make it shorter once the cooling-off period ends.',
              },
            ]}
            onChange={({ detail }) => setMode(detail.value as SnapshotLockMode)}
          />
        </FormField>
        <FormField label="Lock ends">
          <RadioGroup
            ariaLabel="Lock ends"
            value={endsBy}
            items={[
              { value: 'duration', label: 'After a number of days' },
              { value: 'date', label: 'On a date' },
            ]}
            onChange={({ detail }) => setEndsBy(detail.value as 'duration' | 'date')}
          />
        </FormField>
        {endsBy === 'duration' ? (
          <FormField
            label="Lock duration (days)"
            controlId="lock-days"
            constraintText={`1-${MAX_LOCK_DAYS} days`}
            errorText={shown(daysError)}
          >
            <Input
              controlId="lock-days"
              type="number"
              inputMode="numeric"
              value={days}
              onChange={({ detail }) => setDays(detail.value)}
            />
          </FormField>
        ) : (
          <DateTimeField
            label="Expiration date"
            value={expiration}
            constraintText="Coordinated Universal Time (UTC)"
            errorText={shown(expirationError)}
            onChange={setExpiration}
          />
        )}
        {mode === 'compliance' && !isFinal && (
          <FormField
            label={
              <>
                Cooling-off period (hours) - <i>optional</i>
              </>
            }
            controlId="lock-cool-off"
            description="The hours in which the lock can still be changed or removed. Leave it empty to make the lock final right away."
            constraintText={`1-${MAX_COOL_OFF_HOURS} hours`}
            errorText={shown(coolOffError)}
          >
            <Input
              controlId="lock-cool-off"
              type="number"
              inputMode="numeric"
              value={coolOffHours}
              onChange={({ detail }) => setCoolOffHours(detail.value)}
            />
          </FormField>
        )}
        {mode === 'compliance' && (
          <Alert type="warning" header="A compliance lock cannot be undone">
            <FormField errorText={shown(acknowledgeError)}>
              <Checkbox
                checked={isAcknowledged}
                onChange={({ detail }) => setIsAcknowledged(detail.checked)}
              >
                I understand that nobody can unlock or delete this snapshot from the end of the
                cooling-off period until the lock expires.
              </Checkbox>
            </FormField>
          </Alert>
        )}
      </SpaceBetween>
    </FormModal>
  );
}

export function SnapshotLockModal({ snapshot, onDismiss }: SnapshotModalProps) {
  const lock = useSnapshotLock(snapshot.snapshotId);
  if (lock.data === undefined) {
    return <ModalLoading header="Manage snapshot lock" error={lock.error} onDismiss={onDismiss} />;
  }
  return <LockForm snapshot={snapshot} lock={lock.data} onDismiss={onDismiss} />;
}

function FastRestoreForm({
  snapshot,
  zoneNames,
  restores,
  onDismiss,
}: SnapshotModalProps & { zoneNames: string[]; restores: FastSnapshotRestore[] }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const save = useSnapshotSettingMutation((changes: FastRestoreChanges) =>
    snapshotsApi.changeFastRestores(snapshot.snapshotId, changes),
  );
  const stateOf = (zone: string) =>
    restores.find((restore) => restore.availabilityZone === zone)?.state ?? null;
  // Kept as loaded: a save sends only the zones that the user changed since then
  const [loaded] = useState(() =>
    zoneNames.filter((zone) => ACTIVE_RESTORE_STATES.has(stateOf(zone) ?? '')),
  );
  const [selected, setSelected] = useState(loaded);
  const changes: FastRestoreChanges = {
    enabledZones: selected.filter((zone) => !loaded.includes(zone)),
    disabledZones: loaded.filter((zone) => !selected.includes(zone)),
  };

  return (
    <FormModal
      header="Manage fast snapshot restore"
      saving={save.isPending}
      onDismiss={onDismiss}
      onSave={() =>
        save.mutate(changes, {
          onSuccess: () => {
            notify({
              type: 'success',
              content: `Successfully updated fast snapshot restore for ${snapshot.snapshotId}.`,
            });
            onDismiss();
          },
          onError: (error) => reportError(error, 'Failed to update fast snapshot restore'),
        })
      }
    >
      <SpaceBetween size="l">
        <Box variant="p">
          Volumes that you create from {resourceTitle(snapshot.snapshotId, snapshot.name)} in the
          chosen Availability Zones have their full performance from the start.
        </Box>
        <FormField label="Availability Zones">
          <SpaceBetween size="xs">
            {zoneNames.map((zone) => (
              <Checkbox
                key={zone}
                checked={selected.includes(zone)}
                description={<Ec2StateIndicator state={stateOf(zone) ?? 'disabled'} />}
                onChange={({ detail }) =>
                  setSelected((current) =>
                    detail.checked ? [...current, zone] : current.filter((item) => item !== zone),
                  )
                }
              >
                {zone}
              </Checkbox>
            ))}
          </SpaceBetween>
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}

export function FastSnapshotRestoreModal({ snapshot, onDismiss }: SnapshotModalProps) {
  const zones = useAvailabilityZones();
  const restores = useFastSnapshotRestores(snapshot.snapshotId);
  if (!zones.data || !restores.data) {
    return (
      <ModalLoading
        header="Manage fast snapshot restore"
        error={zones.error ?? restores.error}
        onDismiss={onDismiss}
      />
    );
  }
  return (
    <FastRestoreForm
      snapshot={snapshot}
      zoneNames={zones.data.map((zone) => zone.zoneName)}
      restores={restores.data}
      onDismiss={onDismiss}
    />
  );
}

export function ArchiveSnapshotModal({ snapshot, onDismiss }: SnapshotModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const archive = useSnapshotSettingMutation(() =>
    snapshotsApi.archiveSnapshot(snapshot.snapshotId),
  );
  return (
    <FormModal
      header="Archive snapshot"
      saveLabel="Archive snapshot"
      saving={archive.isPending}
      onDismiss={onDismiss}
      onSave={() =>
        archive.mutate(undefined, {
          onSuccess: () => {
            notify({ type: 'success', content: `Archiving snapshot ${snapshot.snapshotId}.` });
            onDismiss();
          },
          onError: (error) =>
            reportError(error, `Failed to archive snapshot ${snapshot.snapshotId}`),
        })
      }
    >
      Archiving turns {resourceTitle(snapshot.snapshotId, snapshot.name)} into a full snapshot in
      the archive tier. You must restore it before you can create volumes from it.
    </FormModal>
  );
}

/** Also changes the days of a temporary restore, or makes it permanent. */
export function RestoreSnapshotModal({ snapshot, onDismiss }: SnapshotModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const restore = useSnapshotSettingMutation((temporaryDays: number | undefined) =>
    snapshotsApi.restoreSnapshot(snapshot.snapshotId, temporaryDays),
  );
  const [restoreType, setRestoreType] = useState<'temporary' | 'permanent'>('temporary');
  const [days, setDays] = useState(String(DEFAULT_TEMPORARY_RESTORE_DAYS));
  const [isSubmitted, setIsSubmitted] = useState(false);
  const isRestored = snapshot.tiering?.restoreExpiryTime != null;
  const header = isRestored ? 'Change restore period' : 'Restore snapshot from archive';
  const daysError =
    restoreType === 'temporary' && !isWholeNumberIn(days, 1, MAX_TEMPORARY_RESTORE_DAYS)
      ? `Enter a whole number of days from 1 to ${MAX_TEMPORARY_RESTORE_DAYS}.`
      : undefined;

  function submit(): void {
    setIsSubmitted(true);
    if (daysError) return;
    restore.mutate(restoreType === 'temporary' ? Number(days) : undefined, {
      onSuccess: () => {
        notify({ type: 'success', content: `Restoring snapshot ${snapshot.snapshotId}.` });
        onDismiss();
      },
      onError: (error) => reportError(error, `Failed to restore snapshot ${snapshot.snapshotId}`),
    });
  }

  return (
    <FormModal
      header={header}
      saveLabel={isRestored ? 'Change restore period' : 'Restore snapshot'}
      saving={restore.isPending}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <Box variant="p">
          {isRestored
            ? `The temporary restore of ${snapshot.snapshotId} ends on ${formatDetailDate(snapshot.tiering?.restoreExpiryTime)}.`
            : `Restore ${resourceTitle(snapshot.snapshotId, snapshot.name)} to the standard tier.`}
        </Box>
        <FormField label="Restore type">
          <RadioGroup
            ariaLabel="Restore type"
            value={restoreType}
            items={[
              {
                value: 'temporary',
                label: 'Temporary',
                description: 'The snapshot goes back to the archive tier when the days are over.',
              },
              {
                value: 'permanent',
                label: 'Permanent',
                description: 'The snapshot stays in the standard tier.',
              },
            ]}
            onChange={({ detail }) => setRestoreType(detail.value as 'temporary' | 'permanent')}
          />
        </FormField>
        {restoreType === 'temporary' && (
          <FormField
            label="Restore period (days)"
            controlId="restore-days"
            description="Counted from today."
            constraintText={`1-${MAX_TEMPORARY_RESTORE_DAYS} days`}
            errorText={isSubmitted ? daysError : undefined}
          >
            <Input
              controlId="restore-days"
              type="number"
              inputMode="numeric"
              value={days}
              onChange={({ detail }) => setDays(detail.value)}
            />
          </FormField>
        )}
      </SpaceBetween>
    </FormModal>
  );
}
