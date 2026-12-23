import type { TableProps } from '@cloudscape-design/components/table';

import { formatValue } from '../../ec2/ec2-format';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import { ResourceLink, VpcLink } from '../components/network-links';
import { VpcResourceList } from '../components/VpcResourceList';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { useVpcFilteredQuery } from '../vpc-filter/use-vpc-filter';
import { clientVpnEndpointPaths } from '../vpc-paths';
import { useClientVpnActions } from './client-vpn-actions';
import type { ClientVpnEndpointSummary } from './client-vpn-api';
import { useClientVpnEndpoints } from './client-vpn-queries';

const COLUMNS: TableProps.ColumnDefinition<ClientVpnEndpointSummary>[] = [
  editableNameColumn(),
  {
    id: 'id',
    header: 'Client VPN endpoint ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ clientVpnEndpointId }) => (
      <ResourceLink paths={clientVpnEndpointPaths} id={clientVpnEndpointId} />
    ),
    sortingField: 'clientVpnEndpointId',
    isRowHeader: true,
  },
  {
    id: 'state',
    header: 'State',
    // "Pending associate" is longer than the usual states
    minWidth: COLUMN_WIDTHS.address,
    cell: ({ state }) => <VpcStateIndicator state={state} />,
    sortingField: 'state',
  },
  {
    id: 'vpcId',
    header: 'VPC ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ vpcId }) => <VpcLink vpcId={vpcId} />,
    sortingField: 'vpcId',
  },
  {
    id: 'clientCidrBlock',
    header: 'Client IPv4 CIDR',
    minWidth: COLUMN_WIDTHS.address,
    cell: ({ clientCidrBlock }) => formatValue(clientCidrBlock),
    sortingField: 'clientCidrBlock',
  },
  {
    id: 'transportProtocol',
    header: 'Transport protocol',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ transportProtocol }) => formatValue(transportProtocol?.toUpperCase()),
    sortingField: 'transportProtocol',
  },
  {
    id: 'vpnPort',
    header: 'VPN port',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ vpnPort }) => vpnPort,
    sortingField: 'vpnPort',
  },
  {
    id: 'description',
    header: 'Description',
    cell: ({ description }) => formatValue(description),
    sortingField: 'description',
  },
];

const vpcIdsOf = (endpoint: ClientVpnEndpointSummary) => [endpoint.vpcId];

export function ClientVpnEndpointListPage() {
  const { query, notice } = useVpcFilteredQuery(useClientVpnEndpoints(), vpcIdsOf);
  return (
    <VpcResourceList
      title="Client VPN endpoints"
      resourceType="Client VPN endpoint"
      paths={clientVpnEndpointPaths}
      query={query}
      description={notice}
      columnDefinitions={COLUMNS}
      inlineEdit={useInlineNameEdit<ClientVpnEndpointSummary>(
        'client-vpn-endpoints',
        (endpoint) => endpoint.clientVpnEndpointId,
      )}
      getId={(endpoint) => endpoint.clientVpnEndpointId}
      getTexts={(endpoint) => [
        endpoint.name,
        endpoint.state,
        endpoint.vpcId,
        endpoint.clientCidrBlock,
        endpoint.transportProtocol,
        endpoint.description,
      ]}
      actions={useClientVpnActions()}
    />
  );
}
