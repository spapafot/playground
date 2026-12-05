import type { KeyValuePairsProps } from '@cloudscape-design/components/key-value-pairs';

import { CopyableValue } from '../../../../components/CopyableValue';
import { RouterLink } from '../../../../components/RouterLink';
import { CopyableSubnetLink, CopyableVpcLink } from '../../../vpc/components/network-links';
import { Ec2StateIndicator } from '../../components/Ec2StateIndicator';
import { formatValue, MISSING_VALUE } from '../../ec2-format';
import { ec2Paths } from '../../ec2-paths';
import { formatList } from '../instance-format';
import type { InstanceDetail } from '../instances-types';
import { copyable, DetailPairs } from './tab-parts';

const HOSTNAME_TYPE_LABELS: Readonly<Record<string, string>> = {
  'ip-name': 'IP name',
  'resource-name': 'Resource name',
};

function hostnameType(instance: InstanceDetail): string {
  const label = instance.hostnameType ? HOSTNAME_TYPE_LABELS[instance.hostnameType] : undefined;
  if (!label) return MISSING_VALUE;
  const hostname =
    instance.hostnameType === 'resource-name'
      ? `${instance.instanceId}.ec2.internal`
      : instance.privateDnsName;
  return hostname ? `${label}: ${hostname}` : label;
}

/** "IPv4 (A)" when the resource-based A record is answered, as captured. */
export function answeredDnsRecords(instance: InstanceDetail): string {
  const records = [
    ...(instance.resourceNameDnsARecord ? ['IPv4 (A)'] : []),
    ...(instance.resourceNameDnsAaaaRecord ? ['IPv6 (AAAA)'] : []),
  ];
  return records.length > 0 ? records.join(', ') : MISSING_VALUE;
}

function imdsVersion(instance: InstanceDetail): string {
  const tokens = instance.metadataOptions?.httpTokens;
  if (tokens === 'required') return 'Required';
  if (tokens === 'optional') return 'Optional';
  return MISSING_VALUE;
}

/** The detail page's summary, and the first section of the split panel's Details tab. */
export function InstanceSummaryPairs({ instance }: { instance: InstanceDetail }) {
  const elasticIps = instance.elasticIps.flatMap((address) =>
    address.publicIp ? [address.publicIp] : [],
  );
  const isElasticIp =
    instance.publicIpAddress !== null && elasticIps.includes(instance.publicIpAddress);
  const items: KeyValuePairsProps.Item[] = [
    { label: 'Instance ID', value: copyable('Instance ID', instance.instanceId) },
    {
      label: 'Public IPv4 address',
      value: copyable('Public IPv4 address', instance.publicIpAddress),
    },
    {
      label: 'Private IPv4 addresses',
      value: copyable('Private IPv4 address', instance.privateIpAddress),
    },
    { label: 'IPv6 address', value: formatList(instance.ipv6Addresses) },
    { label: 'Instance state', value: <Ec2StateIndicator state={instance.state} /> },
    { label: 'Public DNS', value: copyable('Public DNS', instance.publicDnsName) },
    { label: 'Hostname type', value: hostnameType(instance) },
    {
      label: 'Private IP DNS name (IPv4 only)',
      value: copyable('Private IP DNS name', instance.privateDnsName),
    },
    { label: 'Answer private resource DNS name', value: answeredDnsRecords(instance) },
    {
      label: 'Instance type',
      value: instance.instanceType ? (
        <RouterLink href={ec2Paths.instanceTypes}>{instance.instanceType}</RouterLink>
      ) : (
        MISSING_VALUE
      ),
    },
    { label: 'Elastic IP addresses', value: formatList(elasticIps) },
    {
      label: 'Auto-assigned IP address',
      value:
        instance.publicIpAddress && !isElasticIp ? (
          <CopyableValue label="Auto-assigned IP address" value={instance.publicIpAddress}>
            {`${instance.publicIpAddress} [Public IP]`}
          </CopyableValue>
        ) : (
          MISSING_VALUE
        ),
    },
    { label: 'VPC ID', value: <CopyableVpcLink vpcId={instance.vpcId} /> },
    { label: 'IAM role', value: formatValue(instance.iamRoleName) },
    { label: 'Subnet ID', value: <CopyableSubnetLink subnetId={instance.subnetId} /> },
    { label: 'Auto Scaling group name', value: formatValue(instance.autoScalingGroupName) },
    { label: 'IMDSv2', value: imdsVersion(instance) },
    { label: 'Instance ARN', value: copyable('Instance ARN', instance.instanceArn) },
    { label: 'Managed', value: String(instance.managed) },
    { label: 'Operator', value: formatValue(instance.operator) },
  ];
  return <DetailPairs items={items} />;
}
