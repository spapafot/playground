import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';

import { RouterLink } from '../../../../components/RouterLink';
import { Ec2StateIndicator } from '../../components/Ec2StateIndicator';
import { formatDetailDate, formatValue } from '../../ec2-format';
import { ec2Paths } from '../../ec2-paths';
import { formatEnabled, formatYesNo } from '../instance-format';
import { useInstanceBlockDevices } from '../instances-queries';
import type { InstanceBlockDevice, InstanceDetail } from '../instances-types';
import { DetailPairs, DetailSection, FilteredTable } from './tab-parts';
import { VolumeMonitoring } from './VolumeMonitoring';

const ROOT_DEVICE_TYPE_LABELS: Readonly<Record<string, string>> = {
  ebs: 'EBS',
  'instance-store': 'Instance store',
};

const BLOCK_DEVICE_COLUMNS: ReadonlyArray<TableProps.ColumnDefinition<InstanceBlockDevice>> = [
  {
    id: 'volumeId',
    header: 'Volume ID',
    cell: (item) =>
      item.volumeId ? (
        <RouterLink href={ec2Paths.volume(item.volumeId)}>{item.volumeId}</RouterLink>
      ) : (
        formatValue(null)
      ),
    isRowHeader: true,
  },
  { id: 'deviceName', header: 'Device name', cell: (item) => formatValue(item.deviceName) },
  { id: 'size', header: 'Volume size (GiB)', cell: (item) => formatValue(item.sizeGiB) },
  {
    id: 'volumeState',
    header: 'Volume State',
    cell: (item) => <Ec2StateIndicator state={item.volumeState} />,
  },
  {
    id: 'attachmentStatus',
    header: 'Attachment status',
    cell: (item) => <Ec2StateIndicator state={item.attachmentStatus} />,
  },
  {
    id: 'attachTime',
    header: 'Attachment time',
    cell: (item) => formatDetailDate(item.attachTime),
  },
  { id: 'encrypted', header: 'Encrypted', cell: (item) => formatYesNo(item.encrypted) },
  { id: 'kmsKeyId', header: 'KMS key ID', cell: (item) => formatValue(item.kmsKeyId) },
  {
    id: 'deleteOnTermination',
    header: 'Delete on termination',
    cell: (item) => formatYesNo(item.deleteOnTermination),
  },
];

export function StorageTab({ instance }: { instance: InstanceDetail }) {
  const blockDevices = useInstanceBlockDevices(instance.instanceId);
  const volumeCount = (blockDevices.data ?? []).filter((device) => device.volumeId).length;
  const rootDeviceType = instance.rootDeviceType
    ? (ROOT_DEVICE_TYPE_LABELS[instance.rootDeviceType] ?? instance.rootDeviceType)
    : null;
  return (
    <SpaceBetween size="l">
      <DetailSection title="Root device details">
        <DetailPairs
          items={[
            { label: 'Root device name', value: formatValue(instance.rootDeviceName) },
            { label: 'Root device type', value: formatValue(rootDeviceType) },
            { label: 'EBS optimization', value: formatEnabled(instance.ebsOptimized) },
          ]}
        />
      </DetailSection>
      <DetailSection title="Block devices">
        <FilteredTable
          ariaLabel="Block devices"
          items={blockDevices.data ?? []}
          columnDefinitions={BLOCK_DEVICE_COLUMNS}
          filteringPlaceholder="Filter block devices"
          emptyText="No block devices"
          loading={blockDevices.isPending}
          loadingText={blockDevices.error ? blockDevices.error.message : 'Loading block devices'}
        />
      </DetailSection>
      {volumeCount > 0 && (
        <DetailSection title="Volume monitoring" counter={`(${volumeCount})`}>
          <VolumeMonitoring instanceId={instance.instanceId} />
        </DetailSection>
      )}
    </SpaceBetween>
  );
}
