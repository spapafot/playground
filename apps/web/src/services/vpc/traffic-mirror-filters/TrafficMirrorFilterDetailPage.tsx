import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { formatValue } from '../../ec2/ec2-format';
import { DetailsContainer } from '../components/DetailsContainer';
import { DetailTabs } from '../components/DetailTabs';
import { ResourceActions } from '../components/ResourceActions';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { TagsTab } from '../components/TagsTab';
import { trafficMirrorFilterPaths } from '../vpc-paths';
import { useTrafficMirrorFilterActions } from './filter-actions';
import { formatNetworkServices } from './filter-format';
import type { MirrorRule } from './filters-api';
import { useTrafficMirrorFilter } from './filters-queries';
import { MirrorRulesTab } from './MirrorRulesTab';

const ID_LABEL = 'Traffic mirror filter ID';

export function TrafficMirrorFilterDetailPage() {
  const { trafficMirrorFilterId = '' } = useParams();
  const navigate = useNavigate();
  const filter = useTrafficMirrorFilter(trafficMirrorFilterId);
  const actions = useTrafficMirrorFilterActions(() => navigate(trafficMirrorFilterPaths.list));
  // The rules come with the filter, so both tables share its query
  const toRulesQuery = (data: MirrorRule[]) => ({
    data,
    error: filter.error,
    isPending: filter.isPending,
    isFetching: filter.isFetching,
    refetch: filter.refetch,
  });
  return (
    <ResourceDetailLayout
      id={trafficMirrorFilterId}
      resourceType="traffic mirror filter"
      query={filter}
      listHref={trafficMirrorFilterPaths.list}
      listTitle="Traffic mirror filters"
      actions={<ResourceActions resource={filter.data} actions={actions} />}
    >
      {(loaded) => (
        <SpaceBetween size="l">
          <DetailsContainer
            items={[
              {
                label: ID_LABEL,
                value: <CopyableValue label={ID_LABEL} value={loaded.trafficMirrorFilterId} />,
              },
              { label: 'Description', value: formatValue(loaded.description) },
              {
                label: 'Network services',
                value: formatNetworkServices(loaded.mirrorsAmazonDns),
              },
            ]}
          />
          <DetailTabs
            ariaLabel="Traffic mirror filter details tabs"
            tabs={[
              {
                id: 'inbound-rules',
                label: 'Inbound rules',
                content: (
                  <MirrorRulesTab
                    filterId={loaded.trafficMirrorFilterId}
                    direction="ingress"
                    query={toRulesQuery(loaded.inboundRules)}
                  />
                ),
              },
              {
                id: 'outbound-rules',
                label: 'Outbound rules',
                content: (
                  <MirrorRulesTab
                    filterId={loaded.trafficMirrorFilterId}
                    direction="egress"
                    query={toRulesQuery(loaded.outboundRules)}
                  />
                ),
              },
              {
                id: 'tags',
                label: 'Tags',
                content: (
                  <TagsTab
                    resourceId={loaded.trafficMirrorFilterId}
                    tags={loaded.tags}
                    invalidates={['traffic-mirror-filters']}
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
