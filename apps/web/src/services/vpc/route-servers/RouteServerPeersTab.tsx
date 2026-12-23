import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { formatStateLabel, formatValue, MISSING_VALUE } from '../../ec2/ec2-format';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { EntriesTable } from '../components/EntriesTable';
import { getGoneReason, isGone } from '../components/gone-resource';
import { manageTagsAction } from '../components/ResourceActions';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { routeServerPaths } from '../vpc-paths';
import { LIVENESS_LABELS } from './liveness-detection';
import { CREATE_PEER_SEGMENT, CREATE_PEER_TITLE } from './route-server-pages';
import { type RouteServerPeer, routeServersApi } from './route-servers-api';
import {
  useRouteServerChange,
  useRouteServerEndpoints,
  useRouteServerPeers,
} from './route-servers-queries';

const SESSION_UP = 'up';

function SessionStatus({ status }: { status: string | null }) {
  if (!status) return <>{MISSING_VALUE}</>;
  return (
    <StatusIndicator type={status === SESSION_UP ? 'success' : 'error'}>
      {formatStateLabel(status)}
    </StatusIndicator>
  );
}

const COLUMNS: TableProps.ColumnDefinition<RouteServerPeer>[] = [
  { id: 'name', header: 'Name', cell: ({ name }) => formatValue(name), sortingField: 'name' },
  {
    id: 'peerId',
    header: 'Route server peer ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ peerId }) => peerId,
    sortingField: 'peerId',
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
    id: 'endpointId',
    header: 'Route server endpoint ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ endpointId }) => formatValue(endpointId),
    sortingField: 'endpointId',
  },
  {
    id: 'peerAddress',
    header: 'Peer address',
    minWidth: COLUMN_WIDTHS.address,
    cell: ({ peerAddress }) => formatValue(peerAddress),
  },
  {
    id: 'peerAsn',
    header: 'Peer ASN',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ peerAsn }) => formatValue(peerAsn),
  },
  {
    id: 'livenessDetection',
    header: 'Peer liveness detection',
    minWidth: COLUMN_WIDTHS.address,
    cell: ({ livenessDetection }) =>
      livenessDetection ? (LIVENESS_LABELS[livenessDetection] ?? livenessDetection) : MISSING_VALUE,
  },
  {
    id: 'bgpStatus',
    header: 'BGP status',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ bgpStatus }) => <SessionStatus status={bgpStatus} />,
  },
  {
    id: 'bfdStatus',
    header: 'BFD status',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ bfdStatus }) => <SessionStatus status={bfdStatus} />,
  },
];

/** The "Route server peers" tab. */
export function RouteServerPeersTab({ routeServerId }: { routeServerId: string }) {
  const navigate = useNavigate();
  const endpoints = useRouteServerEndpoints(routeServerId);
  const hasNoEndpoint = endpoints.data?.every(isGone) ?? false;
  const deletion = useRouteServerChange((peerId: string) =>
    routeServersApi.deletePeer(routeServerId, peerId),
  );
  return (
    <EntriesTable
      title="Route server peers"
      query={useRouteServerPeers(routeServerId)}
      columns={COLUMNS}
      getKey={(peer) => peer.peerId}
      getTexts={(peer) => [
        peer.name,
        peer.peerId,
        peer.state,
        peer.endpointId,
        peer.peerAddress,
        peer.bgpStatus,
      ]}
      emptyDescription="A peer is the BGP session between an endpoint and a network appliance."
      creation={{
        label: CREATE_PEER_TITLE,
        disabledReason: hasNoEndpoint ? 'Create a route server endpoint first.' : undefined,
        onClick: () => navigate(routeServerPaths.subpage(routeServerId, CREATE_PEER_SEGMENT)),
      }}
      actions={[
        {
          ...manageTagsAction<RouteServerPeer>((peer) => peer.peerId, ['route-servers']),
          getDisabledReason: getGoneReason,
        },
        {
          id: 'delete',
          text: 'Delete route server peer',
          getDisabledReason: getGoneReason,
          renderDialog: ({ peerId }, close) => (
            <DeleteResourceModal
              resourceType="route server peer"
              name={peerId}
              deletion={deletion}
              variables={peerId}
              onDismiss={close}
            />
          ),
        },
      ]}
    />
  );
}
