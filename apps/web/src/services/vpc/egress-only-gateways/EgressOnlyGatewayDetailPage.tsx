import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { DetailsContainer } from '../components/DetailsContainer';
import { DetailTabs } from '../components/DetailTabs';
import { CopyableVpcLink } from '../components/network-links';
import { ResourceActions } from '../components/ResourceActions';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { TagsTab } from '../components/TagsTab';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { egressOnlyGatewayPaths } from '../vpc-paths';
import { egressOnlyGatewayActions } from './egress-only-gateway-actions';
import { useEgressOnlyGateway } from './egress-only-gateways-queries';

const ID_LABEL = 'Egress-only internet gateway ID';

export function EgressOnlyGatewayDetailPage() {
  const { egressOnlyInternetGatewayId = '' } = useParams();
  const navigate = useNavigate();
  const gateway = useEgressOnlyGateway(egressOnlyInternetGatewayId);
  const actions = egressOnlyGatewayActions(() => navigate(egressOnlyGatewayPaths.list));
  return (
    <ResourceDetailLayout
      id={egressOnlyInternetGatewayId}
      resourceType="egress-only internet gateway"
      query={gateway}
      listHref={egressOnlyGatewayPaths.list}
      listTitle="Egress-only internet gateways"
      actions={<ResourceActions resource={gateway.data} actions={actions} />}
    >
      {({ egressOnlyInternetGatewayId: id, state, vpcId, tags }) => (
        <SpaceBetween size="l">
          <DetailsContainer
            items={[
              { label: ID_LABEL, value: <CopyableValue label={ID_LABEL} value={id} /> },
              { label: 'State', value: <VpcStateIndicator state={state} /> },
              { label: 'VPC ID', value: <CopyableVpcLink vpcId={vpcId} /> },
            ]}
          />
          <DetailTabs
            ariaLabel="Egress-only internet gateway details tabs"
            tabs={[
              {
                id: 'tags',
                label: 'Tags',
                content: (
                  <TagsTab resourceId={id} tags={tags} invalidates={['egress-only-gateways']} />
                ),
              },
            ]}
          />
        </SpaceBetween>
      )}
    </ResourceDetailLayout>
  );
}
