import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { formatValue } from '../../ec2/ec2-format';
import { DetailsContainer } from '../components/DetailsContainer';
import { DetailTabs } from '../components/DetailTabs';
import { ResourceActions } from '../components/ResourceActions';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { TagsTab } from '../components/TagsTab';
import { trafficMirrorTargetPaths } from '../vpc-paths';
import { useTrafficMirrorTargetActions } from './target-actions';
import { formatTargetType } from './target-types';
import { TargetResourceLink } from './TargetResourceLink';
import { useTrafficMirrorTarget } from './targets-queries';

const ID_LABEL = 'Traffic mirror target ID';

export function TrafficMirrorTargetDetailPage() {
  const { trafficMirrorTargetId = '' } = useParams();
  const navigate = useNavigate();
  const target = useTrafficMirrorTarget(trafficMirrorTargetId);
  const actions = useTrafficMirrorTargetActions(() => navigate(trafficMirrorTargetPaths.list));
  return (
    <ResourceDetailLayout
      id={trafficMirrorTargetId}
      resourceType="traffic mirror target"
      query={target}
      listHref={trafficMirrorTargetPaths.list}
      listTitle="Traffic mirror targets"
      actions={<ResourceActions resource={target.data} actions={actions} />}
    >
      {(loaded) => (
        <SpaceBetween size="l">
          <DetailsContainer
            items={[
              {
                label: ID_LABEL,
                value: <CopyableValue label={ID_LABEL} value={loaded.trafficMirrorTargetId} />,
              },
              { label: 'Description', value: formatValue(loaded.description) },
              { label: 'Target type', value: formatTargetType(loaded.targetType) },
              { label: 'Target', value: <TargetResourceLink {...loaded} /> },
              { label: 'Owner ID', value: formatValue(loaded.ownerId) },
            ]}
          />
          <DetailTabs
            ariaLabel="Traffic mirror target details tabs"
            tabs={[
              {
                id: 'tags',
                label: 'Tags',
                content: (
                  <TagsTab
                    resourceId={loaded.trafficMirrorTargetId}
                    tags={loaded.tags}
                    invalidates={['traffic-mirror-targets']}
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
