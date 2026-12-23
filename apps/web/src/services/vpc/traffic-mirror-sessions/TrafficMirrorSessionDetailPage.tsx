import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { formatValue } from '../../ec2/ec2-format';
import { DetailsContainer } from '../components/DetailsContainer';
import { DetailTabs } from '../components/DetailTabs';
import { EmulatorLimitAlert } from '../components/EmulatorLimitAlert';
import { ResourceLink } from '../components/network-links';
import { ResourceActions } from '../components/ResourceActions';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { TagsTab } from '../components/TagsTab';
import {
  trafficMirrorFilterPaths,
  trafficMirrorSessionPaths,
  trafficMirrorTargetPaths,
} from '../vpc-paths';
import { NetworkInterfaceLink } from './NetworkInterfaceLink';
import { useTrafficMirrorSessionActions } from './session-actions';
import { formatPacketLength } from './session-form';
import type { TrafficMirrorSessionSummary } from './sessions-api';
import { useTrafficMirrorSession } from './sessions-queries';

const ID_LABEL = 'Traffic mirror session ID';

function SessionDetails({ session }: { session: TrafficMirrorSessionSummary }) {
  const { trafficMirrorSessionId } = session;
  return (
    <SpaceBetween size="l">
      <EmulatorLimitAlert limit="traffic-mirroring" />
      <DetailsContainer
        items={[
          {
            label: ID_LABEL,
            value: <CopyableValue label={ID_LABEL} value={trafficMirrorSessionId} />,
          },
          { label: 'Description', value: formatValue(session.description) },
          { label: 'Source', value: <NetworkInterfaceLink id={session.networkInterfaceId} /> },
          {
            label: 'Target',
            value: (
              <ResourceLink paths={trafficMirrorTargetPaths} id={session.trafficMirrorTargetId} />
            ),
          },
          {
            label: 'Filter',
            value: (
              <ResourceLink paths={trafficMirrorFilterPaths} id={session.trafficMirrorFilterId} />
            ),
          },
          { label: 'Session number', value: formatValue(session.sessionNumber) },
          { label: 'VNI', value: formatValue(session.virtualNetworkId) },
          { label: 'Packet length', value: formatPacketLength(session.packetLength) },
          { label: 'Owner ID', value: formatValue(session.ownerId) },
        ]}
      />
      <DetailTabs
        ariaLabel="Traffic mirror session details tabs"
        tabs={[
          {
            id: 'tags',
            label: 'Tags',
            content: (
              <TagsTab
                resourceId={trafficMirrorSessionId}
                tags={session.tags}
                invalidates={['traffic-mirror-sessions']}
              />
            ),
          },
        ]}
      />
    </SpaceBetween>
  );
}

export function TrafficMirrorSessionDetailPage() {
  const { trafficMirrorSessionId = '' } = useParams();
  const navigate = useNavigate();
  const session = useTrafficMirrorSession(trafficMirrorSessionId);
  const actions = useTrafficMirrorSessionActions(() => navigate(trafficMirrorSessionPaths.list));
  return (
    <ResourceDetailLayout
      id={trafficMirrorSessionId}
      resourceType="traffic mirror session"
      query={session}
      listHref={trafficMirrorSessionPaths.list}
      listTitle="Traffic mirror sessions"
      actions={<ResourceActions resource={session.data} actions={actions} />}
    >
      {(loaded) => <SessionDetails session={loaded} />}
    </ResourceDetailLayout>
  );
}
