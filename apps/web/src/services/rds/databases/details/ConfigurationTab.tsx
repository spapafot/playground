import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CopyableValue } from '../../../../components/CopyableValue';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { formatStorage } from '../../rds-format';
import type { DbCluster, DbInstance, MasterUserSecret } from '../../rds-types';
import { formatCapacityRange, formatEnabled, formatYesNo } from '../databases-format';

const HIDDEN_PASSWORD = '****';
const AURORA_STANDARD_STORAGE = 'aurora';
const AURORA_IO_OPTIMIZED_STORAGE = 'aurora-iopt1';

function joinOrEmpty(values: readonly string[]): string {
  return values.length > 0 ? values.join(', ') : EMPTY_VALUE;
}

function masterPassword(secret: MasterUserSecret | null) {
  if (!secret) return HIDDEN_PASSWORD;
  return (
    <SpaceBetween size="xxs">
      <Box>Managed in AWS Secrets Manager</Box>
      <CopyableValue label="Secret ARN" value={secret.arn} />
    </SpaceBetween>
  );
}

function formatStorageAutoscaling(instance: DbInstance): string {
  return instance.maxAllocatedStorage !== null &&
    instance.allocatedStorage !== null &&
    instance.maxAllocatedStorage > instance.allocatedStorage
    ? 'Enabled'
    : 'Disabled';
}

function instanceStorageItems(instance: DbInstance) {
  return [
    { label: 'Encryption', value: instance.storageEncrypted ? 'Enabled' : 'Not enabled' },
    { label: 'Storage type', value: instance.storageType ?? EMPTY_VALUE },
    { label: 'Storage', value: formatStorage(instance.allocatedStorage) },
    {
      label: 'Provisioned IOPS',
      value: instance.iops === null ? EMPTY_VALUE : `${instance.iops} IOPS`,
    },
    {
      label: 'Storage throughput',
      value:
        instance.storageThroughput === null ? EMPTY_VALUE : `${instance.storageThroughput} MiBps`,
    },
    { label: 'Storage autoscaling', value: formatStorageAutoscaling(instance) },
    { label: 'Maximum storage threshold', value: formatStorage(instance.maxAllocatedStorage) },
  ];
}

// Aurora instances use the cluster volume, so their own storage fields are emulator defaults
function clusterStorageItems(cluster: DbCluster) {
  return [
    { label: 'Encryption', value: cluster.storageEncrypted ? 'Enabled' : 'Not enabled' },
    { label: 'Storage type', value: formatClusterStorageType(cluster.storageType) },
  ];
}

interface InstanceConfigurationTabProps {
  instance: DbInstance;
  /** The cluster of an Aurora member, whose master user, encryption and storage it shares. */
  cluster?: DbCluster | null;
}

/** The instance's "Configuration" tab, built without a capture. */
export function InstanceConfigurationTab({
  instance,
  cluster = null,
}: InstanceConfigurationTabProps) {
  return (
    <Container header={<Header variant="h2">Instance</Header>}>
      <KeyValuePairs
        columns={4}
        items={[
          {
            type: 'group',
            title: 'Configuration',
            items: [
              { label: 'DB instance ID', value: instance.id },
              { label: 'Engine version', value: instance.engineVersion || EMPTY_VALUE },
              { label: 'DB name', value: instance.databaseName ?? EMPTY_VALUE },
              { label: 'License model', value: instance.licenseModel ?? EMPTY_VALUE },
              {
                label: 'Option groups',
                value: joinOrEmpty(instance.optionGroups.map((group) => group.name)),
              },
              {
                label: 'Amazon Resource Name (ARN)',
                value: <CopyableValue label="ARN" value={instance.arn} />,
              },
              { label: 'Resource ID', value: instance.resourceId ?? EMPTY_VALUE },
              { label: 'Created time', value: formatDateTime(instance.createTime) },
              {
                label: 'DB instance parameter group',
                value: joinOrEmpty(instance.parameterGroups.map((group) => group.name)),
              },
              { label: 'Deletion protection', value: formatEnabled(instance.deletionProtection) },
            ],
          },
          {
            type: 'group',
            title: 'Instance class',
            items: [{ label: 'Instance class', value: instance.instanceClass || EMPTY_VALUE }],
          },
          {
            type: 'group',
            title: 'Availability',
            items: [
              {
                label: 'Master username',
                value: instance.masterUsername ?? cluster?.masterUsername ?? EMPTY_VALUE,
              },
              {
                label: 'Master password',
                value: masterPassword(
                  instance.masterUserSecret ?? cluster?.masterUserSecret ?? null,
                ),
              },
              {
                label: 'IAM DB authentication',
                value: formatEnabled(instance.iamDatabaseAuthenticationEnabled),
              },
              { label: 'Multi-AZ', value: formatYesNo(instance.multiAZ) },
              {
                label: 'Secondary Zone',
                value: instance.secondaryAvailabilityZone ?? EMPTY_VALUE,
              },
            ],
          },
          {
            type: 'group',
            title: 'Storage',
            items: cluster ? clusterStorageItems(cluster) : instanceStorageItems(instance),
          },
        ]}
      />
    </Container>
  );
}

// RDS reports Aurora Standard as "aurora" or leaves the storage type out
function formatClusterStorageType(storageType: string | null): string {
  if (!storageType || storageType === AURORA_STANDARD_STORAGE) return 'Aurora Standard';
  return storageType === AURORA_IO_OPTIMIZED_STORAGE ? 'Aurora I/O-Optimized' : storageType;
}

/** The cluster's "Configuration" tab, built without a capture. */
export function ClusterConfigurationTab({ cluster }: { cluster: DbCluster }) {
  return (
    <Container header={<Header variant="h2">Configuration</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          {
            type: 'group',
            title: 'Configuration',
            items: [
              { label: 'DB cluster ID', value: cluster.id },
              { label: 'Engine version', value: cluster.engineVersion || EMPTY_VALUE },
              { label: 'DB name', value: cluster.databaseName ?? EMPTY_VALUE },
              {
                label: 'Amazon Resource Name (ARN)',
                value: <CopyableValue label="ARN" value={cluster.arn} />,
              },
              { label: 'Resource ID', value: cluster.resourceId ?? EMPTY_VALUE },
              { label: 'Created time', value: formatDateTime(cluster.createTime) },
              {
                label: 'DB cluster parameter group',
                value: cluster.parameterGroupName ?? EMPTY_VALUE,
              },
              { label: 'Deletion protection', value: formatEnabled(cluster.deletionProtection) },
            ],
          },
          {
            type: 'group',
            title: 'Capacity',
            items: [
              {
                label: 'Capacity type',
                value: cluster.serverlessV2Scaling ? 'Serverless v2' : 'Provisioned',
              },
              { label: 'Capacity range', value: formatCapacityRange(cluster) },
            ],
          },
          {
            type: 'group',
            title: 'Security and storage',
            items: [
              { label: 'Master username', value: cluster.masterUsername ?? EMPTY_VALUE },
              { label: 'Master password', value: masterPassword(cluster.masterUserSecret) },
              {
                label: 'IAM DB authentication',
                value: formatEnabled(cluster.iamDatabaseAuthenticationEnabled),
              },
              {
                label: 'Encryption',
                value: cluster.storageEncrypted ? 'Enabled' : 'Not enabled',
              },
              { label: 'Storage type', value: formatClusterStorageType(cluster.storageType) },
            ],
          },
        ]}
      />
    </Container>
  );
}
