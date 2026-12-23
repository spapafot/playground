import type { TableProps } from '@cloudscape-design/components/table';

import { formatValue } from '../../ec2/ec2-format';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import { ResourceLink } from '../components/network-links';
import { VpcResourceList } from '../components/VpcResourceList';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { transitGatewayPaths } from '../vpc-paths';
import { useTransitGatewayActions } from './transit-gateway-actions';
import type { TransitGatewaySummary } from './transit-gateways-api';
import { useTransitGateways } from './transit-gateways-queries';

const COLUMNS: TableProps.ColumnDefinition<TransitGatewaySummary>[] = [
  editableNameColumn(),
  {
    id: 'id',
    header: 'Transit gateway ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: (gateway) => <ResourceLink paths={transitGatewayPaths} id={gateway.transitGatewayId} />,
    sortingField: 'transitGatewayId',
    isRowHeader: true,
  },
  {
    id: 'ownerId',
    header: 'Owner ID',
    minWidth: COLUMN_WIDTHS.accountId,
    cell: (gateway) => formatValue(gateway.ownerId),
    sortingField: 'ownerId',
  },
  {
    id: 'state',
    header: 'State',
    minWidth: COLUMN_WIDTHS.state,
    cell: (gateway) => <VpcStateIndicator state={gateway.state} />,
    sortingField: 'state',
  },
];

export function TransitGatewayListPage() {
  return (
    <VpcResourceList
      title="Transit gateways"
      resourceType="transit gateway"
      paths={transitGatewayPaths}
      query={useTransitGateways()}
      columnDefinitions={COLUMNS}
      inlineEdit={useInlineNameEdit<TransitGatewaySummary>(
        'transit-gateways',
        (gateway) => gateway.transitGatewayId,
      )}
      getId={(gateway) => gateway.transitGatewayId}
      getTexts={({ name, state, ownerId, description }) => [name, state, ownerId, description]}
      actions={useTransitGatewayActions()}
    />
  );
}
