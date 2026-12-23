import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { formatValue } from '../../ec2/ec2-format';
import { DetailsContainer } from '../components/DetailsContainer';
import { DetailTabs } from '../components/DetailTabs';
import { EmulatorLimitAlert } from '../components/EmulatorLimitAlert';
import { CopyableVpcLink } from '../components/network-links';
import { ResourceActions } from '../components/ResourceActions';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { TagsTab } from '../components/TagsTab';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { routeServerPaths } from '../vpc-paths';
import { AssociationTab } from './AssociationTab';
import { PropagationsTab } from './PropagationsTab';
import { useRouteServerActions } from './route-server-actions';
import { formatMinutes } from './route-server-form';
import { ENDPOINTS_TAB, PEERS_TAB } from './route-server-pages';
import type { RouteServerSummary } from './route-servers-api';
import { useRouteServer } from './route-servers-queries';
import { RouteServerEndpointsTab } from './RouteServerEndpointsTab';
import { RouteServerPeersTab } from './RouteServerPeersTab';

const ID_LABEL = 'Route server ID';

function RouteServerDetails({ routeServer }: { routeServer: RouteServerSummary }) {
  const { routeServerId } = routeServer;
  return (
    <SpaceBetween size="l">
      <EmulatorLimitAlert limit="route-servers" />
      <DetailsContainer
        items={[
          { label: ID_LABEL, value: <CopyableValue label={ID_LABEL} value={routeServerId} /> },
          { label: 'State', value: <VpcStateIndicator state={routeServer.state} /> },
          { label: 'Amazon side ASN', value: formatValue(routeServer.amazonSideAsn) },
          { label: 'VPC ID', value: <CopyableVpcLink vpcId={routeServer.vpcId} /> },
          {
            label: 'Association state',
            value: <VpcStateIndicator state={routeServer.associationState} />,
          },
          {
            label: 'Persist routes',
            value: <VpcStateIndicator state={routeServer.persistRoutesState} />,
          },
          { label: 'Persist duration', value: formatMinutes(routeServer.persistRoutesDuration) },
        ]}
      />
      <DetailTabs
        ariaLabel="Route server details tabs"
        tabs={[
          {
            id: 'association',
            label: 'Association',
            content: <AssociationTab routeServer={routeServer} />,
          },
          {
            id: ENDPOINTS_TAB,
            label: 'Route server endpoints',
            content: <RouteServerEndpointsTab routeServer={routeServer} />,
          },
          {
            id: PEERS_TAB,
            label: 'Route server peers',
            content: <RouteServerPeersTab routeServerId={routeServerId} />,
          },
          {
            id: 'propagations',
            label: 'Propagations',
            content: <PropagationsTab routeServer={routeServer} />,
          },
          {
            id: 'tags',
            label: 'Tags',
            content: (
              <TagsTab
                resourceId={routeServerId}
                tags={routeServer.tags}
                invalidates={['route-servers']}
              />
            ),
          },
        ]}
      />
    </SpaceBetween>
  );
}

export function RouteServerDetailPage() {
  const { routeServerId = '' } = useParams();
  const navigate = useNavigate();
  const routeServer = useRouteServer(routeServerId);
  const actions = useRouteServerActions(() => navigate(routeServerPaths.list));
  return (
    <ResourceDetailLayout
      id={routeServerId}
      resourceType="route server"
      query={routeServer}
      listHref={routeServerPaths.list}
      listTitle="Route servers"
      actions={<ResourceActions resource={routeServer.data} actions={actions} />}
    >
      {(loaded) => <RouteServerDetails routeServer={loaded} />}
    </ResourceDetailLayout>
  );
}
