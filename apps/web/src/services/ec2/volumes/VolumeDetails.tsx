import Box from '@cloudscape-design/components/box';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { formatDetailDate, formatGiB, formatValue, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { encryptionLabel, statusCheckOf, yesNo } from './volume-format';
import { useAutoEnableIo } from './volumes-queries';
import type { VolumeStatusSummary, VolumeSummary } from './volumes-types';

const DETAIL_COLUMNS = 4;
const STATUS_COLUMNS = 4;

/** "Attached resources": one line per attachment, with a warning for terminated instances. */
export function AttachedResources({ volume }: { volume: VolumeSummary }) {
  if (volume.attachments.length === 0) return <>{MISSING_VALUE}</>;
  return (
    <SpaceBetween size="xxs">
      {volume.attachments.map((attachment) => (
        <div key={`${attachment.instanceId}-${attachment.device ?? ''}`}>
          <RouterLink href={ec2Paths.instance(attachment.instanceId)}>
            {attachment.instanceId}
          </RouterLink>
          {attachment.instanceName ? ` (${attachment.instanceName})` : ''}:{' '}
          {attachment.device ?? MISSING_VALUE} ({attachment.state ?? MISSING_VALUE})
          {attachment.instanceState === 'terminated' && (
            <Box>
              <StatusIndicator type="warning">Attached to a terminated instance</StatusIndicator>
            </Box>
          )}
        </div>
      ))}
    </SpaceBetween>
  );
}

export function StatusCheck({ status }: { status: VolumeStatusSummary | null }) {
  const check = statusCheckOf(status?.status);
  if (!check) return <>{MISSING_VALUE}</>;
  return <StatusIndicator type={check.type}>{check.label}</StatusIndicator>;
}

/** The volume's key-values, shared by the split panel and the detail page. */
export function VolumeDetails({ volume }: { volume: VolumeSummary }) {
  return (
    <KeyValuePairs
      columns={DETAIL_COLUMNS}
      items={[
        {
          label: 'Volume ID',
          value: <CopyableValue label="Volume ID" value={volume.volumeId} />,
        },
        { label: 'Size', value: formatGiB(volume.sizeGiB) },
        { label: 'Type', value: formatValue(volume.volumeType) },
        { label: 'Volume status', value: <StatusCheck status={volume.status} /> },
        { label: 'Volume state', value: <Ec2StateIndicator state={volume.state} /> },
        { label: 'IOPS', value: formatValue(volume.iops) },
        { label: 'Throughput', value: formatValue(volume.throughput) },
        { label: 'Encryption', value: encryptionLabel(volume.encrypted) },
        { label: 'KMS key ID', value: formatValue(volume.kmsKeyId) },
        { label: 'KMS key alias', value: MISSING_VALUE },
        {
          label: 'Snapshot',
          value: volume.snapshotId ? (
            <RouterLink href={ec2Paths.snapshot(volume.snapshotId)}>{volume.snapshotId}</RouterLink>
          ) : (
            MISSING_VALUE
          ),
        },
        { label: 'Availability Zone', value: formatValue(volume.availabilityZone) },
        { label: 'Created', value: formatDetailDate(volume.createTime) },
        { label: 'Multi-Attach enabled', value: yesNo(volume.multiAttachEnabled) },
        { label: 'Attached resources', value: <AttachedResources volume={volume} /> },
        { label: 'Fast snapshot restored', value: yesNo(volume.fastRestored) },
        { label: 'Managed', value: String(volume.managed) },
      ]}
    />
  );
}

const IO_LABELS: Readonly<Record<string, string>> = {
  passed: 'Passed',
  failed: 'Failed',
  'not-applicable': 'Not applicable',
  normal: 'Normal',
  degraded: 'Degraded',
  'severely-degraded': 'Severely degraded',
  stalled: 'Stalled',
};

function ioLabel(value: string | null): string {
  return value ? (IO_LABELS[value] ?? value) : MISSING_VALUE;
}

/** The Status checks tab: the volume status and its I/O checks from DescribeVolumeStatus. */
export function VolumeStatusChecks({ volume }: { volume: VolumeSummary }) {
  const autoEnableIo = useAutoEnableIo(volume.volumeId);
  return (
    <KeyValuePairs
      columns={STATUS_COLUMNS}
      items={[
        { label: 'Volume status', value: <StatusCheck status={volume.status} /> },
        { label: 'I/O status', value: ioLabel(volume.status?.ioEnabled ?? null) },
        { label: 'I/O performance', value: ioLabel(volume.status?.ioPerformance ?? null) },
        {
          label: 'Auto-enabled I/O',
          value: autoEnableIo.data === undefined ? MISSING_VALUE : yesNo(autoEnableIo.data),
        },
      ]}
    />
  );
}
