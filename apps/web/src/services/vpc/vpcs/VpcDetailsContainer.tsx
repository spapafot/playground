import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';

import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { RouterLink } from '../../../components/RouterLink';
import { Ec2StateIndicator } from '../../ec2/components/Ec2StateIndicator';
import { formatValue, MISSING_VALUE } from '../../ec2/ec2-format';
import { BlockPublicAccessIndicator } from '../components/BlockPublicAccessIndicator';
import {
  DhcpOptionSetLink,
  EncryptionControlLink,
  NetworkAclLink,
} from '../components/network-links';
import { vpcPaths } from '../vpc-paths';
import { formatEnabled, formatYesNo } from '../vpc-format';
import { formatEncryptionMode } from '../encryption-controls/encryption-control-display';
import { formatIpv6Block, formatIpv6Pools } from './vpc-display';
import type { VpcDetail } from './vpcs-types';

const DETAILS_COLUMNS = 4;

function copyable(label: string, value: string | null) {
  return value ? <CopyableValue label={label} value={value} /> : MISSING_VALUE;
}

function lines(values: readonly string[]) {
  if (values.length === 0) return MISSING_VALUE;
  return (
    <>
      {values.map((value) => (
        <Box key={value}>{value}</Box>
      ))}
    </>
  );
}

function mainRouteTable(routeTableId: string | null) {
  if (!routeTableId) return MISSING_VALUE;
  return <RouterLink href={vpcPaths.routeTable(routeTableId)}>{routeTableId}</RouterLink>;
}

/**
 * The "Details" container of a VPC, read column by column as captured (03). Playground leaves
 * out "Route 53 Resolver DNS Firewall rule groups".
 */
export function VpcDetailsContainer({ vpc }: { vpc: VpcDetail }) {
  const columns: KeyValuePairsProps.Group[] = [
    {
      type: 'group',
      items: [
        { label: 'VPC ID', value: copyable('VPC ID', vpc.vpcId) },
        { label: 'DNS resolution', value: formatEnabled(vpc.dnsResolution) },
        {
          label: 'Main network ACL',
          value: <NetworkAclLink networkAclId={vpc.mainNetworkAclId} />,
        },
        {
          label: 'IPv6 CIDR (Network border group)',
          value: lines(vpc.ipv6CidrBlocks.map(formatIpv6Block)),
        },
        {
          label: 'Encryption control ID',
          value: <EncryptionControlLink controlId={vpc.encryptionControl?.id} />,
        },
      ],
    },
    {
      type: 'group',
      items: [
        { label: 'State', value: <Ec2StateIndicator state={vpc.state} /> },
        { label: 'Tenancy', value: formatValue(vpc.tenancy) },
        { label: 'Default VPC', value: formatYesNo(vpc.isDefault) },
        {
          label: 'Network Address Usage metrics',
          value: formatEnabled(vpc.networkAddressUsageMetrics),
        },
        {
          label: 'Encryption control mode',
          value: formatEncryptionMode(vpc.encryptionControl?.mode),
        },
      ],
    },
    {
      type: 'group',
      items: [
        {
          label: 'Block Public Access',
          value: <BlockPublicAccessIndicator mode={vpc.blockPublicAccess} />,
        },
        {
          label: 'DHCP option set',
          value: <DhcpOptionSetLink dhcpOptionsId={vpc.dhcpOptionsId} />,
        },
        { label: 'IPv4 CIDR', value: lines(vpc.ipv4CidrBlocks.map((block) => block.cidrBlock)) },
      ],
    },
    {
      type: 'group',
      items: [
        { label: 'DNS hostnames', value: formatEnabled(vpc.dnsHostnames) },
        { label: 'Main route table', value: mainRouteTable(vpc.mainRouteTableId) },
        { label: 'IPv6 pool', value: formatIpv6Pools(vpc) },
        { label: 'Owner ID', value: copyable('Owner ID', vpc.ownerId) },
      ],
    },
  ];
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="VPC details" />}>
          Details
        </Header>
      }
    >
      <KeyValuePairs columns={DETAILS_COLUMNS} items={columns} />
    </Container>
  );
}
