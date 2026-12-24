import type { TableProps } from '@cloudscape-design/components/table';

import { RouterLink } from '../../../components/RouterLink';
import { ec2Paths } from '../../ec2/ec2-paths';
import { formatValue, MISSING_VALUE } from '../../ec2/ec2-format';
import { VpcLink } from '../components/network-links';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { formatIpAddressType } from '../endpoints/endpoint-format';
import type { ServiceLoadBalancer } from './endpoint-services-api';

export const LOAD_BALANCER_COLUMNS: TableProps.ColumnDefinition<ServiceLoadBalancer>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ name, state }) =>
      // A deleted load balancer has no page any more
      name && state !== 'deleted' ? (
        <RouterLink href={ec2Paths.loadBalancer(name)}>{name}</RouterLink>
      ) : (
        formatValue(name)
      ),
    isRowHeader: true,
  },
  { id: 'state', header: 'State', cell: ({ state }) => <VpcStateIndicator state={state} /> },
  {
    id: 'vpcId',
    header: 'VPC ID',
    cell: ({ vpcId }) => (vpcId ? <VpcLink vpcId={vpcId} /> : MISSING_VALUE),
  },
  {
    id: 'availabilityZones',
    header: 'Availability Zones',
    cell: ({ availabilityZones }) => formatValue(availabilityZones.join(', ')),
  },
  {
    id: 'ipAddressType',
    header: 'IP address type',
    cell: ({ ipAddressType }) => formatIpAddressType(ipAddressType),
  },
];
