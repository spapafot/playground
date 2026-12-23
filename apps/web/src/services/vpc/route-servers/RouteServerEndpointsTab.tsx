import type { TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { formatValue } from '../../ec2/ec2-format';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { EntriesTable } from '../components/EntriesTable';
import { getGoneReason } from '../components/gone-resource';
import { SubnetLink } from '../components/network-links';
import { manageTagsAction } from '../components/ResourceActions';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { routeServerPaths } from '../vpc-paths';
import {
  CREATE_ENDPOINT_SEGMENT,
  CREATE_ENDPOINT_TITLE,
  NO_VPC_REASON,
} from './route-server-pages';
import {
  type RouteServerEndpoint,
  routeServersApi,
  type RouteServerSummary,
} from './route-servers-api';
import { useRouteServerChange, useRouteServerEndpoints } from './route-servers-queries';

const COLUMNS: TableProps.ColumnDefinition<RouteServerEndpoint>[] = [
  { id: 'name', header: 'Name', cell: ({ name }) => formatValue(name), sortingField: 'name' },
  {
    id: 'endpointId',
    header: 'Route server endpoint ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ endpointId }) => endpointId,
    sortingField: 'endpointId',
    isRowHeader: true,
  },
  {
    id: 'state',
    header: 'State',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ state }) => <VpcStateIndicator state={state} />,
    sortingField: 'state',
  },
  {
    id: 'subnetId',
    header: 'Subnet ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ subnetId }) => <SubnetLink subnetId={subnetId} />,
    sortingField: 'subnetId',
  },
  {
    id: 'networkInterfaceId',
    header: 'ENI ID',
    minWidth: COLUMN_WIDTHS.id,
    // The emulator does not list this network interface, so there is no page to link
    cell: ({ networkInterfaceId }) => formatValue(networkInterfaceId),
  },
  {
    id: 'networkInterfaceAddress',
    header: 'ENI address',
    minWidth: COLUMN_WIDTHS.address,
    cell: ({ networkInterfaceAddress }) => formatValue(networkInterfaceAddress),
  },
];

/** The "Route server endpoints" tab. */
export function RouteServerEndpointsTab({ routeServer }: { routeServer: RouteServerSummary }) {
  const { routeServerId, vpcId } = routeServer;
  const navigate = useNavigate();
  const deletion = useRouteServerChange((endpointId: string) =>
    routeServersApi.deleteEndpoint(routeServerId, endpointId),
  );
  return (
    <EntriesTable
      title="Route server endpoints"
      query={useRouteServerEndpoints(routeServerId)}
      columns={COLUMNS}
      getKey={(endpoint) => endpoint.endpointId}
      getTexts={(endpoint) => [
        endpoint.name,
        endpoint.endpointId,
        endpoint.state,
        endpoint.subnetId,
        endpoint.networkInterfaceAddress,
      ]}
      emptyDescription="Network appliances open their BGP sessions to an endpoint."
      creation={{
        label: CREATE_ENDPOINT_TITLE,
        disabledReason: vpcId === null ? NO_VPC_REASON : undefined,
        onClick: () => navigate(routeServerPaths.subpage(routeServerId, CREATE_ENDPOINT_SEGMENT)),
      }}
      actions={[
        {
          ...manageTagsAction<RouteServerEndpoint>(
            (endpoint) => endpoint.endpointId,
            ['route-servers'],
          ),
          getDisabledReason: getGoneReason,
        },
        {
          id: 'delete',
          text: 'Delete route server endpoint',
          getDisabledReason: getGoneReason,
          renderDialog: ({ endpointId }, close) => (
            <DeleteResourceModal
              resourceType="route server endpoint"
              name={endpointId}
              deletion={deletion}
              variables={endpointId}
              onDismiss={close}
            >
              Delete its route server peers first.
            </DeleteResourceModal>
          ),
        },
      ]}
    />
  );
}
