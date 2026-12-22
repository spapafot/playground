import type { TableProps } from '@cloudscape-design/components/table';

import { formatValue } from '../../ec2/ec2-format';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import type { VpcIpv4CidrBlock, VpcIpv6CidrBlock } from './vpcs-types';

/** The columns of the CIDRs tab and of Edit CIDRs. */
export const IPV4_CIDR_COLUMNS: TableProps.ColumnDefinition<VpcIpv4CidrBlock>[] = [
  { id: 'cidr', header: 'CIDR', cell: (block) => block.cidrBlock, isRowHeader: true },
  {
    id: 'status',
    header: 'Status',
    cell: (block) => <VpcStateIndicator state={block.state} />,
  },
  { id: 'primary', header: 'Primary', cell: (block) => (block.isPrimary ? 'Yes' : 'No') },
];

export const IPV6_CIDR_COLUMNS: TableProps.ColumnDefinition<VpcIpv6CidrBlock>[] = [
  { id: 'cidr', header: 'CIDR', cell: (block) => block.cidrBlock, isRowHeader: true },
  {
    id: 'status',
    header: 'Status',
    cell: (block) => <VpcStateIndicator state={block.state} />,
  },
  { id: 'pool', header: 'Pool', cell: (block) => formatValue(block.pool) },
  {
    id: 'networkBorderGroup',
    header: 'Network border group',
    cell: (block) => formatValue(block.networkBorderGroup),
  },
];

export const IPV4_CIDRS_EMPTY = {
  emptyTitle: 'No IPv4 CIDRs',
  emptyDescription: 'This VPC has no IPv4 CIDR blocks.',
};
export const IPV6_CIDRS_EMPTY = {
  emptyTitle: 'No IPv6 CIDRs',
  emptyDescription: 'This VPC has no IPv6 CIDR blocks.',
};
