import Box from '@cloudscape-design/components/box';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Table from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';

import { RouterLink } from '../../../components/RouterLink';
import { SubnetLink } from '../../vpc/components/network-links';
import { CapacityReservationLink } from '../capacity-reservations/CapacityReservationLink';
import { preferenceLabel } from '../capacity-reservations/capacity-reservation-rules';
import { DedicatedHostLink } from '../dedicated-hosts/DedicatedHostLink';
import { formatValue, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { settingName } from '../launch/source-settings';
import { decodeBase64 } from '../launch/user-data';
import {
  enabledLabel,
  formatAutoRecovery,
  formatBandwidth,
  formatCpuCounts,
  formatCreditSpecification,
  formatEnabledState,
  formatHostnameType,
  formatList,
  formatMarketType,
  formatMetadataVersion,
  formatShutdownBehavior,
  formatSpotOptions,
  formatTenancy,
} from './launch-template-format';
import type { LaunchTemplateData } from './launch-templates-types';

const DETAIL_COLUMNS = 3;
/** Settings without a field in the launch forms that this page shows under their own labels. */
const SHOWN_SETTINGS: readonly string[] = [
  'SecurityGroups',
  'IamInstanceProfile.Name',
  'CapacityReservationSpecification.CapacityReservationPreference',
];

interface ResourceTagRow {
  key: string;
  value: string;
  resourceTypes: string[];
}

/** One row per tag key and value, with every resource type the version tags with it. */
function resourceTagRows(data: LaunchTemplateData): ResourceTagRow[] {
  const rows = new Map<string, ResourceTagRow>();
  for (const specification of data.tagSpecifications) {
    for (const tag of specification.tags) {
      const id = JSON.stringify([tag.key, tag.value]);
      const row = rows.get(id) ?? { key: tag.key, value: tag.value, resourceTypes: [] };
      row.resourceTypes.push(specification.resourceType);
      rows.set(id, row);
    }
  }
  return [...rows.values()];
}

function emptyText(text: string) {
  return (
    <Box textAlign="center" color="inherit">
      <b>{text}</b>
    </Box>
  );
}

function InstanceDetails({ data }: { data: LaunchTemplateData }) {
  return (
    <KeyValuePairs
      columns={DETAIL_COLUMNS}
      items={[
        {
          label: 'AMI ID',
          value: data.imageId ? (
            <RouterLink href={ec2Paths.ami(data.imageId)}>{data.imageId}</RouterLink>
          ) : (
            MISSING_VALUE
          ),
        },
        { label: 'Instance type', value: formatValue(data.instanceType) },
        { label: 'Key pair name', value: formatValue(data.keyName) },
        { label: 'Security groups', value: formatList(data.securityGroupNames) },
        { label: 'Security group IDs', value: formatList(data.securityGroupIds) },
        { label: 'Availability Zone', value: formatValue(data.availabilityZone) },
        { label: 'Subnet ID', value: <SubnetLink subnetId={data.subnetId} /> },
        { label: 'Auto-assign public IP', value: enabledLabel(data.associatePublicIpAddress) },
        { label: 'Placement group', value: formatValue(data.placementGroupName) },
        { label: 'Tenancy', value: formatTenancy(data.tenancy) },
        { label: 'Tenancy host ID', value: <DedicatedHostLink id={data.hostId} /> },
      ]}
    />
  );
}

function Storage({ data }: { data: LaunchTemplateData }) {
  return (
    <Table
      variant="embedded"
      items={data.blockDevices}
      empty={emptyText('No volumes')}
      columnDefinitions={[
        {
          id: 'deviceName',
          header: 'Device name',
          cell: (device) => formatValue(device.deviceName),
          isRowHeader: true,
        },
        { id: 'snapshot', header: 'Snapshot', cell: (device) => formatValue(device.snapshotId) },
        {
          id: 'size',
          header: 'Size (GiB)',
          cell: (device) => formatValue(device.volumeSizeGiB),
        },
        { id: 'type', header: 'Volume type', cell: (device) => formatValue(device.volumeType) },
        { id: 'iops', header: 'IOPS', cell: (device) => formatValue(device.iops) },
        {
          id: 'throughput',
          header: 'Throughput',
          cell: (device) => formatValue(device.throughput),
        },
        { id: 'encrypted', header: 'Encrypted', cell: (device) => enabledLabel(device.encrypted) },
        { id: 'kmsKey', header: 'KMS key', cell: (device) => formatValue(device.kmsKeyId) },
        {
          id: 'deleteOnTermination',
          header: 'Delete on termination',
          cell: (device) => enabledLabel(device.deleteOnTermination),
        },
      ]}
    />
  );
}

function ResourceTags({ data }: { data: LaunchTemplateData }) {
  return (
    <Table
      variant="embedded"
      items={resourceTagRows(data)}
      empty={emptyText('No resource tags')}
      columnDefinitions={[
        { id: 'key', header: 'Key', cell: (row) => row.key, isRowHeader: true },
        { id: 'value', header: 'Value', cell: (row) => formatValue(row.value) },
        {
          id: 'resourceTypes',
          header: 'Resource types',
          cell: (row) => row.resourceTypes.join(', '),
        },
      ]}
    />
  );
}

function NetworkInterfaces({ data }: { data: LaunchTemplateData }) {
  return (
    <Table
      variant="embedded"
      items={data.networkInterfaces}
      empty={emptyText('No network interfaces')}
      columnDefinitions={[
        {
          id: 'deviceIndex',
          header: 'Device index',
          cell: (networkInterface) => formatValue(networkInterface.deviceIndex),
          isRowHeader: true,
        },
        {
          id: 'networkInterfaceId',
          header: 'Network interface ID',
          cell: (networkInterface) => formatValue(networkInterface.networkInterfaceId),
        },
        {
          id: 'description',
          header: 'Description',
          cell: (networkInterface) => formatValue(networkInterface.description),
        },
        {
          id: 'subnetId',
          header: 'Subnet ID',
          cell: (networkInterface) => <SubnetLink subnetId={networkInterface.subnetId} />,
        },
        {
          id: 'groupIds',
          header: 'Security group IDs',
          cell: (networkInterface) => formatList(networkInterface.groupIds),
        },
        {
          id: 'publicIp',
          header: 'Auto-assign public IP',
          cell: (networkInterface) => enabledLabel(networkInterface.associatePublicIpAddress),
        },
        {
          id: 'privateIp',
          header: 'Primary IP',
          cell: (networkInterface) => formatValue(networkInterface.privateIpAddress),
        },
        {
          id: 'secondaryIps',
          header: 'Secondary IPs',
          cell: (networkInterface) => formatValue(networkInterface.secondaryPrivateIpAddressCount),
        },
        {
          id: 'interfaceType',
          header: 'Interface type',
          cell: (networkInterface) => formatValue(networkInterface.interfaceType),
        },
        {
          id: 'enaExpress',
          header: 'ENA Express',
          cell: (networkInterface) => enabledLabel(networkInterface.enaExpress),
        },
        {
          id: 'enaQueues',
          header: 'ENA queues',
          cell: (networkInterface) => formatValue(networkInterface.enaQueueCount),
        },
        {
          id: 'deleteOnTermination',
          header: 'Delete on termination',
          cell: (networkInterface) => enabledLabel(networkInterface.deleteOnTermination),
        },
      ]}
    />
  );
}

function UserData({ userData }: { userData: string | null }) {
  if (!userData) return <>{MISSING_VALUE}</>;
  // Data that is not UTF-8 text is shown as stored
  return <Box variant="pre">{decodeBase64(userData) ?? userData}</Box>;
}

/** The stored settings that have no place of their own on this page. */
function OtherSettings({ data }: { data: LaunchTemplateData }) {
  const texts = [
    ...data.otherSettings
      .filter(({ name }) => !SHOWN_SETTINGS.includes(name))
      .map((setting) => `${settingName(setting)}: ${setting.value}`),
    ...data.networkInterfaces.flatMap((item) => {
      const of = `device index ${item.deviceIndex ?? 0}`;
      return [
        ...item.otherSettings.map(
          (setting) => `${settingName({ ...setting, of })}: ${setting.value}`,
        ),
        ...(item.listedAddresses.length > 0
          ? [`Addresses of ${of}: ${item.listedAddresses.join(', ')}`]
          : []),
      ];
    }),
  ];
  if (texts.length === 0) return <>{MISSING_VALUE}</>;
  return (
    <>
      {texts.map((text) => (
        <div key={text}>{text}</div>
      ))}
    </>
  );
}

function AdvancedDetails({ data }: { data: LaunchTemplateData }) {
  const metadata = data.metadataOptions;
  return (
    <KeyValuePairs
      columns={DETAIL_COLUMNS}
      items={[
        {
          label: 'IAM instance profile',
          value: formatValue(data.iamInstanceProfileName ?? data.iamInstanceProfileArn),
        },
        {
          label: 'Hostname type',
          value: formatHostnameType(data.hostnameOptions?.hostnameType ?? null),
        },
        {
          label: 'Resource-based IPv4 (A record) DNS requests',
          value: enabledLabel(data.hostnameOptions?.resourceNameDnsARecord ?? null),
        },
        {
          label: 'Resource-based IPv6 (AAAA record) DNS requests',
          value: enabledLabel(data.hostnameOptions?.resourceNameDnsAaaaRecord ?? null),
        },
        { label: 'Instance auto-recovery', value: formatAutoRecovery(data.autoRecovery) },
        { label: 'Shutdown behavior', value: formatShutdownBehavior(data.shutdownBehavior) },
        { label: 'Stop - Hibernate behavior', value: enabledLabel(data.hibernation) },
        { label: 'Termination protection', value: enabledLabel(data.terminationProtection) },
        { label: 'Stop protection', value: enabledLabel(data.stopProtection) },
        { label: 'Detailed CloudWatch monitoring', value: enabledLabel(data.monitoring) },
        {
          label: 'Credit specification',
          value: formatCreditSpecification(data.creditSpecification),
        },
        { label: 'EBS-optimized instance', value: enabledLabel(data.ebsOptimized) },
        {
          label: 'Instance bandwidth configuration',
          value: formatBandwidth(data.bandwidthWeighting),
        },
        { label: 'Purchasing option', value: formatMarketType(data.instanceMarketType) },
        { label: 'Spot Instance options', value: formatSpotOptions(data.spotOptions) },
        {
          label: 'Capacity reservation',
          value: data.capacityReservationId ? (
            <CapacityReservationLink id={data.capacityReservationId} />
          ) : (
            preferenceLabel(data.capacityReservationPreference)
          ),
        },
        { label: 'Nitro Enclave', value: enabledLabel(data.nitroEnclave) },
        { label: 'CPU options', value: formatCpuCounts(data.cpuOptions) },
        {
          label: 'Nested virtualization',
          value: formatEnabledState(data.cpuOptions?.nestedVirtualization ?? null),
        },
        { label: 'AMD SEV-SNP', value: formatEnabledState(data.cpuOptions?.amdSevSnp ?? null) },
        {
          label: 'Metadata accessible',
          value: formatEnabledState(metadata?.httpEndpoint ?? null),
        },
        {
          label: 'Metadata version',
          value: formatMetadataVersion(metadata?.httpTokens ?? null),
        },
        {
          label: 'Metadata response hop limit',
          value: formatValue(metadata?.httpPutResponseHopLimit),
        },
        {
          label: 'Allow tags in metadata',
          value: formatEnabledState(metadata?.instanceMetadataTags ?? null),
        },
        {
          label: 'Metadata IPv6 endpoint',
          value: formatEnabledState(metadata?.httpProtocolIpv6 ?? null),
        },
        { label: 'User data', value: <UserData userData={data.userData} /> },
        { label: 'Other settings', value: <OtherSettings data={data} /> },
      ]}
    />
  );
}

/** A version's settings in the console's tabs; "-" for what the version does not include. */
export function LaunchTemplateVersionContent({ data }: { data: LaunchTemplateData }) {
  return (
    <Tabs
      ariaLabel="Launch template version"
      tabs={[
        { id: 'instance', label: 'Instance details', content: <InstanceDetails data={data} /> },
        { id: 'storage', label: 'Storage', content: <Storage data={data} /> },
        { id: 'tags', label: 'Resource tags', content: <ResourceTags data={data} /> },
        {
          id: 'network-interfaces',
          label: 'Network interfaces',
          content: <NetworkInterfaces data={data} />,
        },
        { id: 'advanced', label: 'Advanced details', content: <AdvancedDetails data={data} /> },
      ]}
    />
  );
}
