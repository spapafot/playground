import type { TableProps } from '@cloudscape-design/components/table';

import { RouterLink } from '../../../components/RouterLink';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import { VpcLink } from '../components/network-links';
import { VpcResourceList } from '../components/VpcResourceList';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { useVpcFilteredQuery } from '../vpc-filter/use-vpc-filter';
import { egressOnlyGatewayPaths } from '../vpc-paths';
import { egressOnlyGatewayActions } from './egress-only-gateway-actions';
import type { EgressOnlyGatewaySummary } from './egress-only-gateways-api';
import { useEgressOnlyGateways } from './egress-only-gateways-queries';

const COLUMNS: TableProps.ColumnDefinition<EgressOnlyGatewaySummary>[] = [
  editableNameColumn(),
  {
    id: 'id',
    header: 'Egress-only internet gateway ID',
    minWidth: COLUMN_WIDTHS.id,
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
    minWidth: COLUMN_WIDTHS.state,
    cell: (gateway) => <VpcStateIndicator state={gateway.state} />,
    sortingField: 'state',
  },
  {
    id: 'vpcId',
    header: 'VPC ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: (gateway) => <VpcLink vpcId={gateway.vpcId} />,
    sortingField: 'vpcId',
  },
];
const ACTIONS = egressOnlyGatewayActions();

const vpcIdsOf = (gateway: EgressOnlyGatewaySummary) => [gateway.vpcId];

export function EgressOnlyGatewayListPage() {
  const { query, notice } = useVpcFilteredQuery(useEgressOnlyGateways(), vpcIdsOf);
  return (
    <VpcResourceList
      title="Egress-only internet gateways"
      resourceType="egress-only internet gateway"
      paths={egressOnlyGatewayPaths}
      query={query}
      description={notice}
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
