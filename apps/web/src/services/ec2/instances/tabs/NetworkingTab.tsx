import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';

import { RouterLink } from '../../../../components/RouterLink';
import {
  CopyableSubnetLink,
  CopyableVpcLink,
  SubnetLink,
  VpcLink,
} from '../../../vpc/components/network-links';
import { formatDetailDate, formatValue } from '../../ec2-format';
import { ec2Paths } from '../../ec2-paths';
import { formatBandwidth } from '../../launch-templates/launch-template-format';
import { formatEnabled, formatInterfaceType, formatList, formatYesNo } from '../instance-format';
import type {
  InstanceDetail,
  InstanceElasticIp,
  InstanceNetworkInterfaceSummary,
} from '../instances-types';
import { answeredDnsRecords } from './InstanceSummaryPairs';
import { copyable, DetailPairs, DetailSection, FilteredTable } from './tab-parts';

const INTERFACE_COLUMNS: ReadonlyArray<
  TableProps.ColumnDefinition<InstanceNetworkInterfaceSummary>
> = [
  {
    id: 'interfaceId',
    header: 'Interface ID',
    cell: (item) => (
      <RouterLink href={ec2Paths.networkInterface(item.networkInterfaceId)}>
        {item.networkInterfaceId}
      </RouterLink>
    ),
    isRowHeader: true,
  },
  { id: 'deviceIndex', header: 'Device index', cell: (item) => formatValue(item.deviceIndex) },
  { id: 'cardIndex', header: 'Card index', cell: (item) => formatValue(item.networkCardIndex) },
  { id: 'description', header: 'Description', cell: (item) => formatValue(item.description) },
  {
    id: 'publicIp',
    header: 'Public IPv4 address',
    cell: (item) => formatValue(item.publicIpAddress),
  },
  {
    id: 'privateIp',
    header: 'Private IPv4 address',
    cell: (item) => formatValue(item.privateIpAddress),
  },
  {
    id: 'privateDns',
    header: 'Private IPv4 DNS',
    cell: (item) => formatValue(item.privateDnsName),
  },
  { id: 'ipv6', header: 'IPv6 addresses', cell: (item) => formatList(item.ipv6Addresses) },
  {
    id: 'attachTime',
    header: 'Attachment time',
    cell: (item) => formatDetailDate(item.attachTime),
  },
  { id: 'owner', header: 'Interface owner', cell: (item) => formatValue(item.ownerId) },
  {
    id: 'attachmentStatus',
    header: 'Attachment status',
    cell: (item) => formatValue(item.attachmentStatus),
  },
  { id: 'vpcId', header: 'VPC ID', cell: (item) => <VpcLink vpcId={item.vpcId} /> },
  { id: 'subnetId', header: 'Subnet ID', cell: (item) => <SubnetLink subnetId={item.subnetId} /> },
  {
    id: 'deleteOnTermination',
    header: 'Delete on terminate',
    cell: (item) => formatYesNo(item.deleteOnTermination),
  },
  {
    id: 'sourceDestCheck',
    header: 'Source / destination check',
    cell: (item) => formatYesNo(item.sourceDestCheck),
  },
  {
    id: 'securityGroups',
    header: 'Security groups',
    cell: (item) => formatList(item.securityGroups.map((group) => group.groupName)),
  },
  {
    id: 'interfaceType',
    header: 'Interface type',
    cell: (item) => formatInterfaceType(item.interfaceType),
  },
  { id: 'ipv4Prefixes', header: 'IPv4 prefixes', cell: (item) => formatList(item.ipv4Prefixes) },
  { id: 'ipv6Prefixes', header: 'IPv6 prefixes', cell: (item) => formatList(item.ipv6Prefixes) },
  { id: 'enaExpress', header: 'ENA Express', cell: (item) => formatEnabled(item.enaExpress) },
  {
    id: 'enaExpressUdp',
    header: 'ENA Express UDP',
    cell: (item) => formatEnabled(item.enaExpressUdp),
  },
  { id: 'enaQueues', header: 'ENA queues', cell: (item) => item.enaQueueCount ?? 'Default' },
];

const ELASTIC_IP_COLUMNS: ReadonlyArray<TableProps.ColumnDefinition<InstanceElasticIp>> = [
  { id: 'name', header: 'Name', cell: (item) => formatValue(item.name) },
  {
    id: 'publicIp',
    header: 'Allocated IPv4 address',
    cell: (item) => formatValue(item.publicIp),
    isRowHeader: true,
  },
  { id: 'type', header: 'Type', cell: () => 'Public IP' },
  { id: 'pool', header: 'Address pool', cell: (item) => formatValue(item.publicIpv4Pool) },
  {
    id: 'allocationId',
    header: 'Allocation ID',
    cell: (item) =>
      item.allocationId ? (
        <RouterLink href={ec2Paths.elasticIp(item.allocationId)}>{item.allocationId}</RouterLink>
      ) : (
        formatValue(null)
      ),
  },
];

export function NetworkingTab({ instance }: { instance: InstanceDetail }) {
  const secondaryAddresses = instance.networkInterfaces.flatMap(
    (networkInterface) => networkInterface.secondaryPrivateIpAddresses,
  );
  return (
    <SpaceBetween size="l">
      <DetailSection title="Networking details">
        <DetailPairs
          items={[
            { label: 'VPC ID', value: <CopyableVpcLink vpcId={instance.vpcId} /> },
            { label: 'Subnet ID', value: <CopyableSubnetLink subnetId={instance.subnetId} /> },
            { label: 'Availability zone', value: formatValue(instance.availabilityZone) },
            { label: 'Availability zone ID', value: formatValue(instance.availabilityZoneId) },
            {
              label: 'Instance bandwidth configuration',
              value: formatBandwidth(instance.bandwidthWeighting),
            },
          ]}
        />
      </DetailSection>
      <DetailSection title="IP addresses">
        <DetailPairs
          items={[
            {
              label: 'Public IPv4 address',
              value: copyable('Public IPv4 address', instance.publicIpAddress),
            },
            {
              label: 'Private IPv4 addresses',
              value: copyable('Private IPv4 address', instance.privateIpAddress),
            },
            { label: 'IPv6 addresses', value: formatList(instance.ipv6Addresses) },
            { label: 'Secondary private IPv4 addresses', value: formatList(secondaryAddresses) },
          ]}
        />
      </DetailSection>
      <DetailSection title="Hostname and DNS">
        <DetailPairs
          items={[
            { label: 'Public DNS', value: copyable('Public DNS', instance.publicDnsName) },
            {
              label: 'Private IP DNS name (IPv4 only)',
              value: copyable('Private IP DNS name', instance.privateDnsName),
            },
            {
              label: 'Public hostname type',
              value: instance.publicDnsName ? 'public-ipv4-dns-name' : formatValue(null),
            },
            { label: 'Private hostname type', value: formatValue(instance.hostnameType) },
            { label: 'Answer private resource DNS name', value: answeredDnsRecords(instance) },
          ]}
        />
      </DetailSection>
      <DetailSection title="Network Interfaces" counter={`(${instance.networkInterfaces.length})`}>
        <FilteredTable
          ariaLabel="Network interfaces"
          items={instance.networkInterfaces}
          columnDefinitions={INTERFACE_COLUMNS}
          filteringPlaceholder="Filter network interfaces"
          emptyText="No network interfaces are attached to this instance"
        />
      </DetailSection>
      <DetailSection title="Elastic IP addresses" counter={`(${instance.elasticIps.length})`}>
        <FilteredTable
          ariaLabel="Elastic IP addresses"
          items={instance.elasticIps}
          columnDefinitions={ELASTIC_IP_COLUMNS}
          filteringPlaceholder="Filter Elastic IP addresses"
          emptyText="No Elastic IP addresses are associated with this instance"
        />
      </DetailSection>
    </SpaceBetween>
  );
}
