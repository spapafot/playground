import type { PropertyFilterProperty } from '@cloudscape-design/collection-hooks';
import Input from '@cloudscape-design/components/input';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { TableProps } from '@cloudscape-design/components/table';

import { RouterLink } from '../../../components/RouterLink';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { formatListDate, formatValue, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { formatList } from './instance-format';
import { summarizeStatusChecks } from './instance-rules';
import type { InstanceSummary } from './instances-types';

/** EC2 tag values have up to 256 characters. */
const MAX_NAME_LENGTH = 256;
const TAG_PROPERTY_PREFIX = 'tag:';
const FILTER_OPERATORS = ['=', '!=', ':', '!:'] as const;
/** The Instance state filter; `/ec2/instances?state=running` presets it (url-filter-query.ts). */
export const INSTANCE_STATE_FILTER_KEY = 'state';

/**
 * A list row: the instance plus flat text for what the property filter matches, because it
 * only compares top-level properties. Tags appear as "tag:<key>".
 */
export type InstanceRow = InstanceSummary & {
  securityGroupNames: string;
  [tagProperty: `tag:${string}`]: string;
};

export function toInstanceRow(instance: InstanceSummary): InstanceRow {
  const row: InstanceRow = {
    ...instance,
    securityGroupNames: instance.securityGroups.map((group) => group.groupName).join(', '),
  };
  for (const tag of instance.tags) {
    row[`${TAG_PROPERTY_PREFIX}${tag.key}`] = tag.value;
  }
  return row;
}

function property(key: string, propertyLabel: string): PropertyFilterProperty {
  return {
    key,
    propertyLabel,
    groupValuesLabel: `${propertyLabel} values`,
    operators: [...FILTER_OPERATORS],
  };
}

const BASE_FILTERING_PROPERTIES: readonly PropertyFilterProperty[] = [
  property('name', 'Name'),
  property('instanceId', 'Instance ID'),
  property(INSTANCE_STATE_FILTER_KEY, 'Instance state'),
  property('instanceType', 'Instance type'),
  property('availabilityZone', 'Availability Zone'),
  property('publicDnsName', 'Public IPv4 DNS'),
  property('publicIpAddress', 'Public IPv4 address'),
  property('privateIpAddress', 'Private IPv4 address'),
  property('elasticIp', 'Elastic IP'),
  property('monitoring', 'Monitoring'),
  property('securityGroupNames', 'Security group name'),
  property('keyName', 'Key name'),
  property('platformDetails', 'Platform details'),
  property('vpcId', 'VPC ID'),
  property('subnetId', 'Subnet ID'),
  property('imageId', 'AMI ID'),
];

/** The fixed properties plus one per tag key in the list, as the console's "tag:" filters. */
export function instanceFilteringProperties(
  instances: readonly InstanceSummary[],
): PropertyFilterProperty[] {
  const tagKeys = [
    ...new Set(instances.flatMap((instance) => instance.tags.map((tag) => tag.key))),
  ];
  return [
    ...BASE_FILTERING_PROPERTIES,
    ...tagKeys.sort().map((key) => ({
      ...property(`${TAG_PROPERTY_PREFIX}${key}`, `${TAG_PROPERTY_PREFIX}${key}`),
      group: 'Tags',
    })),
  ];
}

function StatusCheckCell({ instance }: { instance: InstanceSummary }) {
  const summary = summarizeStatusChecks(instance.state, instance.statusChecks);
  if (!summary) return <>{MISSING_VALUE}</>;
  return <StatusIndicator type={summary.type}>{summary.text}</StatusIndicator>;
}

export const INSTANCE_COLUMNS: ReadonlyArray<TableProps.ColumnDefinition<InstanceRow>> = [
  {
    id: 'name',
    width: 180,
    header: 'Name',
    cell: (item) => formatValue(item.name),
    sortingField: 'name',
    editConfig: {
      ariaLabel: 'Name',
      editIconAriaLabel: 'Edit Name column',
      errorIconAriaLabel: 'Name error',
      validation: (_item, value) =>
        typeof value === 'string' && value.length > MAX_NAME_LENGTH
          ? `The name can have up to ${MAX_NAME_LENGTH} characters.`
          : undefined,
      editingCell: (item, { currentValue, setValue }) => (
        <Input
          autoFocus
          ariaLabel={`Name of ${item.instanceId}`}
          value={typeof currentValue === 'string' ? currentValue : (item.name ?? '')}
          onChange={({ detail }) => setValue(detail.value)}
        />
      ),
    },
  },
  {
    id: 'instanceId',
    width: 200,
    header: 'Instance ID',
    cell: (item) => (
      <RouterLink href={ec2Paths.instance(item.instanceId)}>{item.instanceId}</RouterLink>
    ),
    sortingField: 'instanceId',
    isRowHeader: true,
  },
  {
    id: 'state',
    width: 160,
    header: 'Instance state',
    cell: (item) => <Ec2StateIndicator state={item.state} />,
    sortingField: 'state',
  },
  {
    id: 'instanceType',
    width: 150,
    header: 'Instance type',
    cell: (item) => formatValue(item.instanceType),
    sortingField: 'instanceType',
  },
  {
    id: 'statusCheck',
    // "2/2 checks passed" in full
    width: 200,
    header: 'Status check',
    cell: (item) => <StatusCheckCell instance={item} />,
  },
  {
    id: 'availabilityZone',
    width: 175,
    header: 'Availability Zone',
    cell: (item) => formatValue(item.availabilityZone),
    sortingField: 'availabilityZone',
  },
  {
    id: 'publicDnsName',
    width: 300,
    header: 'Public IPv4 DNS',
    cell: (item) => formatValue(item.publicDnsName),
    sortingField: 'publicDnsName',
  },
  {
    id: 'publicIpAddress',
    width: 170,
    header: 'Public IPv4 address',
    cell: (item) => formatValue(item.publicIpAddress),
    sortingField: 'publicIpAddress',
  },
  {
    id: 'elasticIp',
    width: 140,
    header: 'Elastic IP',
    cell: (item) => formatValue(item.elasticIp),
    sortingField: 'elasticIp',
  },
  { id: 'ipv6Ips', width: 120, header: 'IPv6 IPs', cell: (item) => formatList(item.ipv6Addresses) },
  {
    id: 'monitoring',
    width: 120,
    header: 'Monitoring',
    cell: (item) => formatValue(item.monitoring),
    sortingField: 'monitoring',
  },
  {
    id: 'securityGroupName',
    width: 180,
    header: 'Security group name',
    cell: (item) => formatValue(item.securityGroupNames),
    sortingField: 'securityGroupNames',
  },
  {
    id: 'keyName',
    width: 140,
    header: 'Key name',
    cell: (item) => formatValue(item.keyName),
    sortingField: 'keyName',
  },
  {
    id: 'launchTime',
    width: 200,
    header: 'Launch time',
    cell: (item) => formatListDate(item.launchTime),
    sortingField: 'launchTime',
  },
  {
    id: 'platformDetails',
    width: 150,
    header: 'Platform details',
    cell: (item) => formatValue(item.platformDetails),
    sortingField: 'platformDetails',
  },
  { id: 'managed', width: 110, header: 'Managed', cell: (item) => String(item.managed) },
  { id: 'operator', width: 120, header: 'Operator', cell: (item) => formatValue(item.operator) },
];
