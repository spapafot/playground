import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatDetailDate, formatValue } from '../../ec2/ec2-format';
import { DetailsContainer } from '../components/DetailsContainer';
import { DetailTabs } from '../components/DetailTabs';
import { CopyableVpcLink, VpcLink } from '../components/network-links';
import { ResourceActions } from '../components/ResourceActions';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { TagsTab } from '../components/TagsTab';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { formatEnabled } from '../vpc-format';
import { peeringConnectionPaths, vpcPaths } from '../vpc-paths';
import { usePeeringConnectionActions } from './peering-connection-actions';
import { EDIT_DNS_SEGMENT, EDIT_DNS_TITLE } from './peering-connection-pages';
import type { PeeringConnectionSummary, PeeringRouteTable } from './peering-connections-api';
import { usePeeringConnection, usePeeringRouteTables } from './peering-connections-queries';

const DNS_COLUMNS = 2;
const ID_LABEL = 'Peering connection ID';

function PeeringDetails({ connection }: { connection: PeeringConnectionSummary }) {
  const { requester, accepter } = connection;
  return (
    <DetailsContainer
      items={[
        {
          label: ID_LABEL,
          value: <CopyableValue label={ID_LABEL} value={connection.peeringConnectionId} />,
        },
        { label: 'Status', value: <VpcStateIndicator state={connection.status} /> },
        { label: 'Status message', value: formatValue(connection.statusMessage) },
        { label: 'Expiration time', value: formatDetailDate(connection.expiresAt) },
        {
          label: 'Requester VPC',
          value: <CopyableVpcLink vpcId={requester.vpcId} label="Requester VPC" />,
        },
        { label: 'Requester CIDRs', value: formatValue(requester.cidrBlocks.join(', ')) },
        { label: 'Requester IPv6 CIDRs', value: formatValue(requester.ipv6CidrBlocks.join(', ')) },
        { label: 'Requester owner ID', value: formatValue(requester.ownerId) },
        {
          label: 'Accepter VPC',
          value: <CopyableVpcLink vpcId={accepter.vpcId} label="Accepter VPC" />,
        },
        { label: 'Accepter CIDRs', value: formatValue(accepter.cidrBlocks.join(', ')) },
        { label: 'Accepter IPv6 CIDRs', value: formatValue(accepter.ipv6CidrBlocks.join(', ')) },
        { label: 'Accepter owner ID', value: formatValue(accepter.ownerId) },
      ]}
    />
  );
}

function DnsTab({ connection }: { connection: PeeringConnectionSummary }) {
  const navigate = useNavigate();
  const { peeringConnectionId, requester, accepter, status } = connection;
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <Button
              disabled={status !== 'active'}
              onClick={() =>
                navigate(peeringConnectionPaths.subpage(peeringConnectionId, EDIT_DNS_SEGMENT))
              }
            >
              {EDIT_DNS_TITLE}
            </Button>
          }
        >
          DNS settings
        </Header>
      }
    >
      <KeyValuePairs
        columns={DNS_COLUMNS}
        items={[
          {
            label: 'Requester DNS resolution',
            value: formatEnabled(requester.allowsRemoteDnsResolution),
          },
          {
            label: 'Accepter DNS resolution',
            value: formatEnabled(accepter.allowsRemoteDnsResolution),
          },
        ]}
      />
    </Container>
  );
}

const ROUTE_TABLE_COLUMNS: TableProps.ColumnDefinition<PeeringRouteTable>[] = [
  { id: 'name', header: 'Name', cell: (table) => formatValue(table.name), sortingField: 'name' },
  {
    id: 'id',
    header: 'Route table ID',
    cell: ({ routeTableId }) => (
      <RouterLink href={vpcPaths.routeTable(routeTableId)}>{routeTableId}</RouterLink>
    ),
    sortingField: 'routeTableId',
    isRowHeader: true,
  },
  { id: 'vpc', header: 'VPC', cell: (table) => <VpcLink vpcId={table.vpcId} /> },
  { id: 'destinations', header: 'Destinations', cell: (table) => table.destinations.join(', ') },
];

function RouteTablesTab({ peeringConnectionId }: { peeringConnectionId: string }) {
  return (
    <ResourceTable
      title="Route tables"
      variant="container"
      description="The route tables with a route through this peering connection."
      query={usePeeringRouteTables(peeringConnectionId)}
      columnDefinitions={ROUTE_TABLE_COLUMNS}
      getKey={(table) => table.routeTableId}
      getName={(table) => table.routeTableId}
      getSearchTexts={(table) => [table.routeTableId, table.name ?? '', ...table.destinations]}
      emptyTitle="No route tables"
      emptyDescription="Add a route to the peering connection in the route tables of both VPCs."
    />
  );
}

export function PeeringConnectionDetailPage() {
  const { peeringConnectionId = '' } = useParams();
  const navigate = useNavigate();
  const connection = usePeeringConnection(peeringConnectionId);
  const actions = usePeeringConnectionActions(() => navigate(peeringConnectionPaths.list));
  return (
    <ResourceDetailLayout
      id={peeringConnectionId}
      resourceType="peering connection"
      query={connection}
      listHref={peeringConnectionPaths.list}
      listTitle="Peering connections"
      actions={<ResourceActions resource={connection.data} actions={actions} />}
    >
      {(loaded) => (
        <SpaceBetween size="l">
          {loaded.status === 'pending-acceptance' && (
            <Alert type="info" header="Pending acceptance">
              Accept the request from the Actions menu before traffic can flow between the VPCs.
            </Alert>
          )}
          <PeeringDetails connection={loaded} />
          <DetailTabs
            ariaLabel="Peering connection details tabs"
            tabs={[
              { id: 'dns', label: 'DNS', content: <DnsTab connection={loaded} /> },
              {
                id: 'route-tables',
                label: 'Route tables',
                content: <RouteTablesTab peeringConnectionId={loaded.peeringConnectionId} />,
              },
              {
                id: 'tags',
                label: 'Tags',
                content: (
                  <TagsTab
                    resourceId={loaded.peeringConnectionId}
                    tags={loaded.tags}
                    invalidates={['peering-connections']}
                  />
                ),
              },
            ]}
          />
        </SpaceBetween>
      )}
    </ResourceDetailLayout>
  );
}
