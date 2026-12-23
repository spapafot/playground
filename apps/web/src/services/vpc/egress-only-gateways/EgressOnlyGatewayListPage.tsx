import type { TableProps } from '@cloudscape-design/components/table';

import { RouterLink } from '../../../components/RouterLink';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import { VpcLink } from '../components/network-links';
import { VpcResourceList } from '../components/VpcResourceList';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { egressOnlyGatewayPaths } from '../vpc-paths';
import { egressOnlyGatewayActions } from './egress-only-gateway-actions';
import type { EgressOnlyGatewaySummary } from './egress-only-gateways-api';
import { useEgressOnlyGateways } from './egress-only-gateways-queries';

const COLUMNS: TableProps.ColumnDefinition<EgressOnlyGatewaySummary>[] = [
  editableNameColumn(),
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
      inlineEdit={useInlineNameEdit<EgressOnlyGatewaySummary>(
        'egress-only-gateways',
        (gateway) => gateway.egressOnlyInternetGatewayId,
      )}
      getId={(gateway) => gateway.egressOnlyInternetGatewayId}
      getTexts={(gateway) => [gateway.name, gateway.state, gateway.vpcId]}
      actions={ACTIONS}
    />
  );
}
