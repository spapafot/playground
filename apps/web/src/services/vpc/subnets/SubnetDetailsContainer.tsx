import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import type { ReactNode } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { Ec2StateIndicator } from '../../ec2/components/Ec2StateIndicator';
import { formatValue, MISSING_VALUE } from '../../ec2/ec2-format';
import { BlockPublicAccessIndicator } from '../components/BlockPublicAccessIndicator';
import {
  formatAvailabilityZone,
  formatEnabled,
  formatIdWithName,
  formatYesNo,
} from '../vpc-format';
import { NetworkAclLink } from '../components/network-links';
import { vpcPaths } from '../vpc-paths';
import { formatHostnameType } from './subnet-format';
import type { SubnetSummary } from './subnet-types';

const DETAILS_COLUMNS = 4;

function copyable(label: string, value: string | number | null): ReactNode {
  if (value === null || value === '') return MISSING_VALUE;
  return <CopyableValue label={label} value={String(value)} />;
}

function column(items: KeyValuePairsProps.Pair[]): KeyValuePairsProps.Group {
  return { type: 'group', items };
}

/**
 * The "Details" of a subnet, on its page and in the list's split panel: the captured four
 * columns, read column by column, without the fields the emulator never fills.
 */
export function SubnetDetailsContainer({ subnet }: { subnet: SubnetSummary }) {
  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <KeyValuePairs
        columns={DETAILS_COLUMNS}
        items={[
          column([
            { label: 'Subnet ID', value: copyable('Subnet ID', subnet.subnetId) },
            { label: 'IPv4 CIDR', value: copyable('IPv4 CIDR', subnet.cidrBlock) },
            {
              label: 'Availability Zone',
              value: subnet.availabilityZone ? (
                <CopyableValue label="Availability Zone" value={subnet.availabilityZone}>
                  {formatAvailabilityZone(subnet.availabilityZone, subnet.availabilityZoneId)}
                </CopyableValue>
              ) : (
                MISSING_VALUE
              ),
            },
            { label: 'Network ACL', value: <NetworkAclLink networkAclId={subnet.networkAclId} /> },
          ]),
          column([
            { label: 'Subnet ARN', value: copyable('Subnet ARN', subnet.subnetArn) },
            {
              label: 'Available IPv4 addresses',
              value: copyable('Available IPv4 addresses', subnet.availableIpAddressCount),
            },
            {
              label: 'Network border group',
              value: copyable('Network border group', subnet.networkBorderGroup),
            },
            { label: 'Default subnet', value: formatYesNo(subnet.defaultForAz) },
            { label: 'IPv6-only', value: formatYesNo(subnet.ipv6Native) },
            { label: 'DNS64', value: formatEnabled(subnet.enableDns64) },
          ]),
          column([
            { label: 'State', value: <Ec2StateIndicator state={subnet.state} /> },
            { label: 'IPv6 CIDR', value: formatValue(subnet.ipv6CidrBlock) },
            {
              label: 'IPv6 CIDR association ID',
              value: formatValue(subnet.ipv6CidrAssociationId),
            },
            {
              label: 'VPC',
              value: subnet.vpcId ? (
                <RouterLink href={vpcPaths.vpc(subnet.vpcId)}>
                  {formatIdWithName(subnet.vpcId, subnet.vpcName)}
                </RouterLink>
              ) : (
                MISSING_VALUE
              ),
            },
            {
              label: 'Auto-assign public IPv4 address',
              value: formatYesNo(subnet.mapPublicIpOnLaunch),
            },
            { label: 'Hostname type', value: formatHostnameType(subnet.hostnameType) },
            { label: 'Owner', value: copyable('Owner', subnet.ownerId) },
          ]),
          column([
            {
              label: 'Block Public Access',
              value: <BlockPublicAccessIndicator mode={subnet.blockPublicAccess} />,
            },
            {
              label: 'Route table',
              value: subnet.routeTableId ? (
                <RouterLink href={vpcPaths.routeTable(subnet.routeTableId)}>
                  {formatIdWithName(subnet.routeTableId, subnet.routeTableName)}
                </RouterLink>
              ) : (
                MISSING_VALUE
              ),
            },
            {
              label: 'Auto-assign IPv6 address',
              value: formatYesNo(subnet.assignIpv6AddressOnCreation),
            },
            {
              label: 'Resource name DNS A record',
              value: formatEnabled(subnet.enableResourceNameDnsARecord),
            },
            {
              label: 'Resource name DNS AAAA record',
              value: formatEnabled(subnet.enableResourceNameDnsAAAARecord),
            },
          ]),
        ]}
      />
    </Container>
  );
}
