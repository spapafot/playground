import type { TableProps } from '@cloudscape-design/components/table';

import { RouterLink } from '../../../components/RouterLink';
import { formatValue } from '../../ec2/ec2-format';
import { VpcLink } from '../components/network-links';
import { VpcResourceList } from '../components/VpcResourceList';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { egressOnlyGatewayPaths } from '../vpc-paths';
import { egressOnlyGatewayActions } from './egress-only-gateway-actions';
import type { EgressOnlyGatewaySummary } from './egress-only-gateways-api';
import { useEgressOnlyGateways } from './egress-only-gateways-queries';

const COLUMNS: TableProps.ColumnDefinition<EgressOnlyGatewaySummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (gateway) => formatValue(gateway.name),
    sortingField: 'name',
  },
  {
    id: 'id',
    header: 'Egress-only internet gateway ID',
    cell: (gateway) => (
      <RouterLink href={egressOnlyGatewayPaths.details(gateway.egressOnlyInternetGatewayId)}>
        {gateway.egressOnlyInternetGatewayId}
      </RouterLink>
    ),
    sortingField: 'egressOnlyInternetGatewayId',
    isRowHeader: true,
  },
  {
    id: 'state',
    header: 'State',
    cell: (gateway) => <VpcStateIndicator state={gateway.state} />,
    sortingField: 'state',
  },
  {
    id: 'vpcId',
    header: 'VPC ID',
    cell: (gateway) => <VpcLink vpcId={gateway.vpcId} />,
    sortingField: 'vpcId',
  },
];
const ACTIONS = egressOnlyGatewayActions();

export function EgressOnlyGatewayListPage() {
  return (
    <VpcResourceList
      title="Egress-only internet gateways"
      resourceType="egress-only internet gateway"
      paths={egressOnlyGatewayPaths}
      query={useEgressOnlyGateways()}
      columnDefinitions={COLUMNS}
      getId={(gateway) => gateway.egressOnlyInternetGatewayId}
      getTexts={(gateway) => [gateway.name, gateway.state, gateway.vpcId]}
      actions={ACTIONS}
    />
  );
}
