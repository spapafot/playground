import type { TableProps } from '@cloudscape-design/components/table';

import { formatValue } from '../../ec2/ec2-format';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import { ResourceLink } from '../components/network-links';
import { VpcResourceList } from '../components/VpcResourceList';
import {
  trafficMirrorFilterPaths,
  trafficMirrorSessionPaths,
  trafficMirrorTargetPaths,
} from '../vpc-paths';
import { NetworkInterfaceLink } from './NetworkInterfaceLink';
import { useTrafficMirrorSessionActions } from './session-actions';
import { formatPacketLength } from './session-form';
import type { TrafficMirrorSessionSummary } from './sessions-api';
import { useTrafficMirrorSessions } from './sessions-queries';

const COLUMNS: TableProps.ColumnDefinition<TrafficMirrorSessionSummary>[] = [
  editableNameColumn(),
  {
    id: 'id',
    header: 'Traffic mirror session ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ trafficMirrorSessionId }) => (
      <ResourceLink paths={trafficMirrorSessionPaths} id={trafficMirrorSessionId} />
    ),
    sortingField: 'trafficMirrorSessionId',
    isRowHeader: true,
  },
  {
    id: 'description',
    header: 'Description',
    minWidth: COLUMN_WIDTHS.address,
    cell: ({ description }) => formatValue(description),
    sortingField: 'description',
  },
  {
    id: 'source',
    header: 'Source',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ networkInterfaceId }) => <NetworkInterfaceLink id={networkInterfaceId} />,
    sortingField: 'networkInterfaceId',
  },
  {
    id: 'target',
    header: 'Target',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ trafficMirrorTargetId }) => (
      <ResourceLink paths={trafficMirrorTargetPaths} id={trafficMirrorTargetId} />
    ),
    sortingField: 'trafficMirrorTargetId',
  },
  {
    id: 'filter',
    header: 'Filter',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ trafficMirrorFilterId }) => (
      <ResourceLink paths={trafficMirrorFilterPaths} id={trafficMirrorFilterId} />
    ),
    sortingField: 'trafficMirrorFilterId',
  },
  {
    id: 'sessionNumber',
    header: 'Session number',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ sessionNumber }) => formatValue(sessionNumber),
    sortingField: 'sessionNumber',
  },
  {
    id: 'virtualNetworkId',
    header: 'VNI',
    cell: ({ virtualNetworkId }) => formatValue(virtualNetworkId),
    sortingField: 'virtualNetworkId',
  },
  {
    id: 'packetLength',
    header: 'Packet length',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ packetLength }) => formatPacketLength(packetLength),
    sortingField: 'packetLength',
  },
];

const getId = (session: TrafficMirrorSessionSummary) => session.trafficMirrorSessionId;

export function TrafficMirrorSessionListPage() {
  return (
    <VpcResourceList
      title="Traffic mirror sessions"
      resourceType="traffic mirror session"
      paths={trafficMirrorSessionPaths}
      query={useTrafficMirrorSessions()}
      columnDefinitions={COLUMNS}
      inlineEdit={useInlineNameEdit<TrafficMirrorSessionSummary>('traffic-mirror-sessions', getId)}
      getId={getId}
      getTexts={(session) => [
        session.name,
        session.description,
        session.networkInterfaceId,
        session.trafficMirrorTargetId,
        session.trafficMirrorFilterId,
      ]}
      actions={useTrafficMirrorSessionActions()}
    />
  );
}
