import type { TableProps } from '@cloudscape-design/components/table';

import { RouterLink } from '../../../components/RouterLink';
import { formatListDate, formatValue } from '../../ec2/ec2-format';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import { VpcLink } from '../components/network-links';
import { VpcResourceList } from '../components/VpcResourceList';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { useVpcFilteredQuery } from '../vpc-filter/use-vpc-filter';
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
    minWidth: COLUMN_WIDTHS.id,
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
    minWidth: COLUMN_WIDTHS.state,
    cell: (connection) => <VpcStateIndicator state={connection.status} />,
    sortingField: 'status',
  },
  {
    id: 'requesterVpc',
    header: 'Requester VPC',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ requester }) => <VpcLink vpcId={requester.vpcId} />,
  },
  {
    id: 'accepterVpc',
    header: 'Accepter VPC',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ accepter }) => <VpcLink vpcId={accepter.vpcId} />,
  },
  {
    id: 'requesterCidrs',
    header: 'Requester CIDRs',
    minWidth: COLUMN_WIDTHS.address,
    cell: ({ requester }) => formatCidrs(requester),
  },
  {
    id: 'accepterCidrs',
    header: 'Accepter CIDRs',
    minWidth: COLUMN_WIDTHS.address,
    cell: ({ accepter }) => formatCidrs(accepter),
  },
  {
    id: 'requesterOwner',
    header: 'Requester owner ID',
    minWidth: COLUMN_WIDTHS.accountId,
    cell: ({ requester }) => formatValue(requester.ownerId),
  },
  {
    id: 'accepterOwner',
    header: 'Accepter owner ID',
    minWidth: COLUMN_WIDTHS.accountId,
    cell: ({ accepter }) => formatValue(accepter.ownerId),
  },
  {
    id: 'expiresAt',
    header: 'Expiration time',
    minWidth: COLUMN_WIDTHS.date,
    cell: (connection) => formatListDate(connection.expiresAt),
    sortingField: 'expiresAt',
  },
];

const vpcIdsOf = (connection: PeeringConnectionSummary) => [
  connection.requester.vpcId,
  connection.accepter.vpcId,
];

export function PeeringConnectionListPage() {
  const { query, notice } = useVpcFilteredQuery(usePeeringConnections(), vpcIdsOf);
  return (
    <VpcResourceList
      title="Peering connections"
      resourceType="peering connection"
      paths={peeringConnectionPaths}
      query={query}
      description={notice}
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
