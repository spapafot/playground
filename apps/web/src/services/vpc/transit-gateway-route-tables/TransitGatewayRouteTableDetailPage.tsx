import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseQueryResult } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import type { ResourceQuery } from '../../../components/ResourceTable';
import { formatDetailDate } from '../../ec2/ec2-format';
import { DetailsContainer } from '../components/DetailsContainer';
import { DetailTabs } from '../components/DetailTabs';
import { ResourceLink } from '../components/network-links';
import { ResourceActions } from '../components/ResourceActions';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { TagsTab } from '../components/TagsTab';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { formatYesNo } from '../vpc-format';
import { transitGatewayPaths, transitGatewayRouteTablePaths } from '../vpc-paths';
import { PrefixListReferencesTab } from './PrefixListReferencesTab';
import { getRouteTableActions } from './route-table-actions';
import type { TransitGatewayRouteTableDetail } from './route-tables-api';
import { useTransitGatewayRouteTable } from './route-tables-queries';
import { TableAttachmentsTab } from './TableAttachmentsTab';
import { TransitGatewayRoutesTab } from './TransitGatewayRoutesTab';

const ID_LABEL = 'Transit gateway route table ID';

type RouteTableQuery = UseQueryResult<TransitGatewayRouteTableDetail, ApiError>;

/** The query of one tab: its entries come with the route table. The page shows the error. */
function entriesQuery<Entry>(
  { isPending, isFetching, refetch }: RouteTableQuery,
  data: Entry[],
): ResourceQuery<Entry> {
  return { data, error: null, isPending, isFetching, refetch };
}

interface RouteTableDetailsProps {
  routeTable: TransitGatewayRouteTableDetail;
  query: RouteTableQuery;
}

function RouteTableDetails({ routeTable, query }: RouteTableDetailsProps) {
  const { routeTableId: id } = routeTable;
  return (
    <SpaceBetween size="l">
      <DetailsContainer
        items={[
          { label: ID_LABEL, value: <CopyableValue label={ID_LABEL} value={id} /> },
          { label: 'State', value: <VpcStateIndicator state={routeTable.state} /> },
          {
            label: 'Transit gateway ID',
            value: <ResourceLink paths={transitGatewayPaths} id={routeTable.transitGatewayId} />,
          },
          {
            label: 'Default association route table',
            value: formatYesNo(routeTable.isDefaultAssociation),
          },
          {
            label: 'Default propagation route table',
            value: formatYesNo(routeTable.isDefaultPropagation),
          },
          { label: 'Creation time', value: formatDetailDate(routeTable.creationTime) },
        ]}
      />
      <DetailTabs
        ariaLabel="Transit gateway route table details tabs"
        tabs={[
          {
            id: 'associations',
            label: 'Associations',
            content: (
              <TableAttachmentsTab
                kind="associations"
                routeTable={routeTable}
                query={entriesQuery(query, routeTable.associations)}
              />
            ),
          },
          {
            id: 'propagations',
            label: 'Propagations',
            content: (
              <TableAttachmentsTab
                kind="propagations"
                routeTable={routeTable}
                query={entriesQuery(query, routeTable.propagations)}
              />
            ),
          },
          {
            id: 'prefix-list-references',
            label: 'Prefix list references',
            content: (
              <PrefixListReferencesTab
                routeTable={routeTable}
                query={entriesQuery(query, routeTable.prefixListReferences)}
              />
            ),
          },
          {
            id: 'routes',
            label: 'Routes',
            content: (
              <TransitGatewayRoutesTab
                routeTable={routeTable}
                query={entriesQuery(query, routeTable.routes)}
              />
            ),
          },
          {
            id: 'tags',
            label: 'Tags',
            content: (
              <TagsTab
                resourceId={id}
                tags={routeTable.tags}
                invalidates={['transit-gateway-route-tables']}
              />
            ),
          },
        ]}
      />
    </SpaceBetween>
  );
}

export function TransitGatewayRouteTableDetailPage() {
  const { transitGatewayRouteTableId = '' } = useParams();
  const navigate = useNavigate();
  const routeTable = useTransitGatewayRouteTable(transitGatewayRouteTableId);
  const actions = getRouteTableActions(() => navigate(transitGatewayRouteTablePaths.list));
  return (
    <ResourceDetailLayout
      id={transitGatewayRouteTableId}
      resourceType="transit gateway route table"
      query={routeTable}
      listHref={transitGatewayRouteTablePaths.list}
      listTitle="Transit gateway route tables"
      actions={<ResourceActions resource={routeTable.data} actions={actions} />}
    >
      {(loadedTable) => <RouteTableDetails routeTable={loadedTable} query={routeTable} />}
    </ResourceDetailLayout>
  );
}
