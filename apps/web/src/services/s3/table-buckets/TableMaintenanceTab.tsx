import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';

import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { MaintenanceModal } from './MaintenanceModal';
import { useSetCompaction, useSetSnapshots } from './table-buckets-queries';
import { COMPACTION_STRATEGY_OPTIONS, formatCompactionStrategy } from './table-buckets-text';
import type { MaintenanceJob, TableDetail, TableId } from './table-buckets-types';

const DEFAULT_FILE_SIZE_MB = 512;
const FILE_SIZE_RANGE = { min: 64, max: 512 };
const DEFAULT_MIN_SNAPSHOTS = 1;
const DEFAULT_SNAPSHOT_AGE_HOURS = 120;

const JOB_STATUSES: Record<string, { type: StatusIndicatorProps.Type; text: string }> = {
  Not_Yet_Run: { type: 'pending', text: 'Not yet run' },
  Successful: { type: 'success', text: 'Successful' },
  Failed: { type: 'error', text: 'Failed' },
  Disabled: { type: 'stopped', text: 'Disabled' },
};

/** The last run of a maintenance job, as key-value pairs. */
function jobItems(job: MaintenanceJob | null) {
  const status = job && (JOB_STATUSES[job.status] ?? { type: 'info', text: job.status });
  return [
    {
      label: 'Last job',
      value: status ? (
        <StatusIndicator type={status.type}>{job.failureMessage ?? status.text}</StatusIndicator>
      ) : (
        EMPTY_VALUE
      ),
    },
    { label: 'Last run', value: formatDateTime(job?.lastRun) },
  ];
}

function CompactionSection({ table, id }: { table: TableDetail; id: TableId }) {
  const { isEnabled, targetFileSizeMB, strategy } = table.compaction;
  const setCompaction = useSetCompaction(id);
  const [isEditing, setIsEditing] = useState(false);
  const [draftStrategy, setDraftStrategy] = useState('auto');

  function openEdit(): void {
    // Otherwise the dialog opens with the error of the last try
    setCompaction.reset();
    setDraftStrategy(strategy ?? 'auto');
    setIsEditing(true);
  }

  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            description="Combines small files into larger ones, so queries read fewer files."
            actions={<Button onClick={openEdit}>Edit</Button>}
          >
            Compaction
          </Header>
        }
      >
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Status', value: isEnabled ? 'Enabled' : 'Disabled' },
            { label: 'Target file size (MB)', value: targetFileSizeMB ?? EMPTY_VALUE },
            { label: 'Strategy', value: formatCompactionStrategy(strategy) },
            ...jobItems(table.jobs.compaction),
          ]}
        />
      </Container>
      {isEditing && (
        <MaintenanceModal
          title="Edit compaction"
          settingName="Compaction"
          stored={table.compaction}
          isEnabled={isEnabled}
          numberFields={[
            {
              label: 'Target file size (MB)',
              description: 'From 64 to 512 MB.',
              value: targetFileSizeMB ?? DEFAULT_FILE_SIZE_MB,
              range: FILE_SIZE_RANGE,
            },
          ]}
          successMessage="Successfully edited compaction."
          mutation={setCompaction}
          toSettings={(isOn, [fileSize = DEFAULT_FILE_SIZE_MB]) => ({
            isEnabled: isOn,
            targetFileSizeMB: fileSize,
            strategy: draftStrategy,
          })}
          onDismiss={() => setIsEditing(false)}
        >
          <FormField label="Strategy">
            <Select
              selectedOption={
                COMPACTION_STRATEGY_OPTIONS.find(({ value }) => value === draftStrategy) ?? null
              }
              options={COMPACTION_STRATEGY_OPTIONS}
              onChange={({ detail }) => {
                setCompaction.reset();
                setDraftStrategy(detail.selectedOption.value ?? 'auto');
              }}
            />
          </FormField>
        </MaintenanceModal>
      )}
    </>
  );
}

function SnapshotSection({ table, id }: { table: TableDetail; id: TableId }) {
  const { isEnabled, minSnapshotsToKeep, maxSnapshotAgeHours } = table.snapshots;
  const setSnapshots = useSetSnapshots(id);
  const [isEditing, setIsEditing] = useState(false);

  function openEdit(): void {
    // Otherwise the dialog opens with the error of the last try
    setSnapshots.reset();
    setIsEditing(true);
  }

  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            description="Expires old snapshots of the table and the data only they refer to."
            actions={<Button onClick={openEdit}>Edit</Button>}
          >
            Snapshot management
          </Header>
        }
      >
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Status', value: isEnabled ? 'Enabled' : 'Disabled' },
            { label: 'Minimum snapshots to keep', value: minSnapshotsToKeep ?? EMPTY_VALUE },
            { label: 'Maximum snapshot age (hours)', value: maxSnapshotAgeHours ?? EMPTY_VALUE },
            ...jobItems(table.jobs.snapshots),
          ]}
        />
      </Container>
      {isEditing && (
        <MaintenanceModal
          title="Edit snapshot management"
          settingName="Snapshot management"
          stored={table.snapshots}
          isEnabled={isEnabled}
          numberFields={[
            {
              label: 'Minimum snapshots to keep',
              description: 'These stay, however old they are.',
              value: minSnapshotsToKeep ?? DEFAULT_MIN_SNAPSHOTS,
              range: { min: 1 },
            },
            {
              label: 'Maximum snapshot age (hours)',
              description: 'Older snapshots expire.',
              value: maxSnapshotAgeHours ?? DEFAULT_SNAPSHOT_AGE_HOURS,
              range: { min: 1 },
            },
          ]}
          successMessage="Successfully edited snapshot management."
          mutation={setSnapshots}
          toSettings={(isOn, [minSnapshots = 1, maxAge = 1]) => ({
            isEnabled: isOn,
            minSnapshotsToKeep: minSnapshots,
            maxSnapshotAgeHours: maxAge,
          })}
          onDismiss={() => setIsEditing(false)}
        />
      )}
    </>
  );
}

export function TableMaintenanceTab({ table, id }: { table: TableDetail; id: TableId }) {
  return (
    <SpaceBetween size="l">
      <CompactionSection table={table} id={id} />
      <SnapshotSection table={table} id={id} />
      <Container
        header={
          <Header
            variant="h2"
            description="Set for the whole table bucket, on its Maintenance tab."
          >
            Unreferenced file removal
          </Header>
        }
      >
        <KeyValuePairs columns={3} items={jobItems(table.jobs.fileRemoval)} />
      </Container>
    </SpaceBetween>
  );
}
