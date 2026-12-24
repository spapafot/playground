import type { TableProps } from '@cloudscape-design/components/table';

import { RouterLink } from '../../../components/RouterLink';
import { formatValue } from '../../ec2/ec2-format';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import { VpcLink } from '../components/network-links';
import { VpcResourceList } from '../components/VpcResourceList';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { useVpcFilteredQuery } from '../vpc-filter/use-vpc-filter';
import { virtualPrivateGatewayPaths } from '../vpc-paths';
import { useVirtualPrivateGatewayActions } from './virtual-private-gateway-actions';
import type { VirtualPrivateGatewaySummary } from './virtual-private-gateways-api';
import { useVirtualPrivateGateways } from './virtual-private-gateways-queries';

const COLUMNS: TableProps.ColumnDefinition<VirtualPrivateGatewaySummary>[] = [
  editableNameColumn(),
  {
    id: 'id',
    header: 'Virtual private gateway ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ virtualPrivateGatewayId }) => (
      <RouterLink href={virtualPrivateGatewayPaths.details(virtualPrivateGatewayId)}>
        {virtualPrivateGatewayId}
      </RouterLink>
    ),
    sortingField: 'virtualPrivateGatewayId',
    isRowHeader: true,
  },
  {
    id: 'state',
    header: 'State',
    minWidth: COLUMN_WIDTHS.state,
    cell: (gateway) => <VpcStateIndicator state={gateway.state} />,
    sortingField: 'state',
  },
  { id: 'type', header: 'Type', cell: (gateway) => formatValue(gateway.type) },
  {
    id: 'vpcId',
    header: 'VPC',
    minWidth: COLUMN_WIDTHS.id,
    cell: (gateway) => <VpcLink vpcId={gateway.vpcId} />,
    sortingField: 'vpcId',
  },
  {
    id: 'attachmentState',
    header: 'Attachment state',
    minWidth: COLUMN_WIDTHS.state,
    cell: (gateway) => <VpcStateIndicator state={gateway.attachmentState} />,
    sortingField: 'attachmentState',
  },
  {
    id: 'amazonSideAsn',
    header: 'Amazon side ASN',
    cell: (gateway) => formatValue(gateway.amazonSideAsn),
    sortingField: 'amazonSideAsn',
  },
];

const vpcIdsOf = (gateway: VirtualPrivateGatewaySummary) => [gateway.vpcId];

export function VirtualPrivateGatewayListPage() {
  const { query, notice } = useVpcFilteredQuery(useVirtualPrivateGateways(), vpcIdsOf);
  return (
    <VpcResourceList
      title="Virtual private gateways"
      resourceType="virtual private gateway"
      paths={virtualPrivateGatewayPaths}
      query={query}
      description={notice}
      columnDefinitions={COLUMNS}
      inlineEdit={useInlineNameEdit<VirtualPrivateGatewaySummary>(
        'virtual-private-gateways',
        (gateway) => gateway.virtualPrivateGatewayId,
      )}
      getId={(gateway) => gateway.virtualPrivateGatewayId}
      getTexts={({ name, state, vpcId, attachmentState }) => [name, state, vpcId, attachmentState]}
      actions={useVirtualPrivateGatewayActions()}
    />
  );
}
