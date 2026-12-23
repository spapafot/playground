import type { TableProps } from '@cloudscape-design/components/table';

import { RouterLink } from '../../../components/RouterLink';
import { formatListDate, formatValue } from '../../ec2/ec2-format';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import { VpcLink } from '../components/network-links';
import { VpcResourceList } from '../components/VpcResourceList';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { peeringConnectionPaths } from '../vpc-paths';
import { usePeeringConnectionActions } from './peering-connection-actions';
import type { PeeredVpc, PeeringConnectionSummary } from './peering-connections-api';
import { usePeeringConnections } from './peering-connections-queries';

function formatCidrs({ cidrBlocks, ipv6CidrBlocks }: PeeredVpc): string {
  return formatValue([...cidrBlocks, ...ipv6CidrBlocks].join(', '));
}

const COLUMNS: TableProps.ColumnDefinition<PeeringConnectionSummary>[] = [
  editableNameColumn(),
  {
    id: 'id',
    header: 'Peering connection ID',
    cell: ({ peeringConnectionId }) => (
      <RouterLink href={peeringConnectionPaths.details(peeringConnectionId)}>
        {peeringConnectionId}
      </RouterLink>
    ),
    sortingField: 'peeringConnectionId',
    isRowHeader: true,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (connection) => <VpcStateIndicator state={connection.status} />,
    sortingField: 'status',
  },
  {
    id: 'requesterVpc',
    header: 'Requester VPC',
    cell: ({ requester }) => <VpcLink vpcId={requester.vpcId} />,
  },
  {
    id: 'accepterVpc',
    header: 'Accepter VPC',
    cell: ({ accepter }) => <VpcLink vpcId={accepter.vpcId} />,
  },
  {
    id: 'requesterCidrs',
    header: 'Requester CIDRs',
    cell: ({ requester }) => formatCidrs(requester),
  },
  {
    id: 'accepterCidrs',
    header: 'Accepter CIDRs',
    cell: ({ accepter }) => formatCidrs(accepter),
  },
  {
    id: 'requesterOwner',
    header: 'Requester owner ID',
    cell: ({ requester }) => formatValue(requester.ownerId),
  },
  {
    id: 'accepterOwner',
    header: 'Accepter owner ID',
    cell: ({ accepter }) => formatValue(accepter.ownerId),
  },
  {
    id: 'expiresAt',
    header: 'Expiration time',
    cell: (connection) => formatListDate(connection.expiresAt),
    sortingField: 'expiresAt',
  },
];

export function PeeringConnectionListPage() {
  return (
    <VpcResourceList
      title="Peering connections"
      resourceType="peering connection"
      paths={peeringConnectionPaths}
      query={usePeeringConnections()}
      columnDefinitions={COLUMNS}
      inlineEdit={useInlineNameEdit<PeeringConnectionSummary>(
        'peering-connections',
        (connection) => connection.peeringConnectionId,
      )}
      getId={(connection) => connection.peeringConnectionId}
      getTexts={({ name, status, requester, accepter }) => [
        name,
        status,
        requester.vpcId,
        accepter.vpcId,
        ...requester.cidrBlocks,
        ...accepter.cidrBlocks,
      ]}
      actions={usePeeringConnectionActions()}
    />
  );
}
