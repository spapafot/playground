import type { TableProps } from '@cloudscape-design/components/table';

import { formatValue } from '../../ec2/ec2-format';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import { ResourceLink, VpcLink } from '../components/network-links';
import { VpcResourceList } from '../components/VpcResourceList';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { useVpcFilteredQuery } from '../vpc-filter/use-vpc-filter';
import { routeServerPaths } from '../vpc-paths';
import { useRouteServerActions } from './route-server-actions';
import { formatMinutes } from './route-server-form';
import type { RouteServerSummary } from './route-servers-api';
import { useRouteServers } from './route-servers-queries';

const COLUMNS: TableProps.ColumnDefinition<RouteServerSummary>[] = [
  editableNameColumn(),
  {
    id: 'id',
    header: 'Route server ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ routeServerId }) => <ResourceLink paths={routeServerPaths} id={routeServerId} />,
    sortingField: 'routeServerId',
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
    id: 'amazonSideAsn',
    header: 'Amazon side ASN',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ amazonSideAsn }) => formatValue(amazonSideAsn),
    sortingField: 'amazonSideAsn',
  },
  {
    id: 'vpcId',
    header: 'VPC ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ vpcId }) => <VpcLink vpcId={vpcId} />,
    sortingField: 'vpcId',
  },
  {
    id: 'persistRoutesState',
    header: 'Persist routes',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ persistRoutesState }) => <VpcStateIndicator state={persistRoutesState} />,
    sortingField: 'persistRoutesState',
  },
  {
    id: 'persistRoutesDuration',
    header: 'Persist duration',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ persistRoutesDuration }) => formatMinutes(persistRoutesDuration),
    sortingField: 'persistRoutesDuration',
  },
];

const vpcIdsOf = (routeServer: RouteServerSummary) => [routeServer.vpcId];

export function RouteServerListPage() {
  const { query, notice } = useVpcFilteredQuery(useRouteServers(), vpcIdsOf);
  return (
    <VpcResourceList
      title="Route servers"
      resourceType="route server"
      paths={routeServerPaths}
      query={query}
      description={notice}
      columnDefinitions={COLUMNS}
      inlineEdit={useInlineNameEdit<RouteServerSummary>(
        'route-servers',
        (routeServer) => routeServer.routeServerId,
      )}
      getId={(routeServer) => routeServer.routeServerId}
      getTexts={({ name, state, vpcId, amazonSideAsn }) => [
        name,
        state,
        vpcId,
        amazonSideAsn === null ? null : String(amazonSideAsn),
      ]}
      actions={useRouteServerActions()}
    />
  );
}
