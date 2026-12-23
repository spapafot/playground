import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { formatValue } from '../../ec2/ec2-format';
import { DetailsContainer } from '../components/DetailsContainer';
import { DetailTabs } from '../components/DetailTabs';
import { CopyableVpcLink } from '../components/network-links';
import { ResourceActions } from '../components/ResourceActions';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { TagsTab } from '../components/TagsTab';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { GatewayVpnConnectionsTab } from '../vpn-connections/GatewayVpnConnectionsTab';
import { virtualPrivateGatewayPaths } from '../vpc-paths';
import { useVirtualPrivateGatewayActions } from './virtual-private-gateway-actions';
import { useVirtualPrivateGateway } from './virtual-private-gateways-queries';

const ID_LABEL = 'Virtual private gateway ID';

export function VirtualPrivateGatewayDetailPage() {
  const { virtualPrivateGatewayId = '' } = useParams();
  const navigate = useNavigate();
  const gateway = useVirtualPrivateGateway(virtualPrivateGatewayId);
  const actions = useVirtualPrivateGatewayActions(() => navigate(virtualPrivateGatewayPaths.list));
  return (
    <ResourceDetailLayout
      id={virtualPrivateGatewayId}
      resourceType="virtual private gateway"
      query={gateway}
      listHref={virtualPrivateGatewayPaths.list}
      listTitle="Virtual private gateways"
      actions={<ResourceActions resource={gateway.data} actions={actions} />}
    >
      {({ virtualPrivateGatewayId: id, tags, ...details }) => (
        <SpaceBetween size="l">
          <DetailsContainer
            items={[
              { label: ID_LABEL, value: <CopyableValue label={ID_LABEL} value={id} /> },
              { label: 'State', value: <VpcStateIndicator state={details.state} /> },
              { label: 'Type', value: formatValue(details.type) },
              { label: 'VPC', value: <CopyableVpcLink label="VPC" vpcId={details.vpcId} /> },
              {
                label: 'Attachment state',
                value: <VpcStateIndicator state={details.attachmentState} />,
              },
              { label: 'Amazon side ASN', value: formatValue(details.amazonSideAsn) },
            ]}
          />
          <DetailTabs
            ariaLabel="Virtual private gateway details tabs"
            tabs={[
              {
                id: 'vpn-connections',
                label: 'Site-to-Site VPN connections',
                content: (
                  <GatewayVpnConnectionsTab gatewayKey="virtualPrivateGatewayId" gatewayId={id} />
                ),
              },
              {
                id: 'tags',
                label: 'Tags',
                content: (
                  <TagsTab resourceId={id} tags={tags} invalidates={['virtual-private-gateways']} />
                ),
              },
            ]}
          />
        </SpaceBetween>
      )}
    </ResourceDetailLayout>
  );
}
