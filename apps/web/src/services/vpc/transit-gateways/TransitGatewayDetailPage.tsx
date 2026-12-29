import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { formatDetailDate, formatValue } from '../../ec2/ec2-format';
import { DetailsContainer } from '../components/DetailsContainer';
import { DetailTabs } from '../components/DetailTabs';
import { ResourceLink } from '../components/network-links';
import { ResourceActions } from '../components/ResourceActions';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { TagsTab } from '../components/TagsTab';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { FlowLogsTab } from '../flow-logs/FlowLogsTab';
import { GatewayAttachmentsTab } from '../transit-gateway-attachments/GatewayAttachmentsTab';
import { formatEnabled } from '../vpc-format';
import { transitGatewayPaths, transitGatewayRouteTablePaths } from '../vpc-paths';
import { GatewayVpnConnectionsTab } from '../vpn-connections/GatewayVpnConnectionsTab';
import { useTransitGatewayActions } from './transit-gateway-actions';
import type { TransitGatewaySummary } from './transit-gateways-api';
import { useTransitGateway } from './transit-gateways-queries';

const ID_LABEL = 'Transit gateway ID';

function TransitGatewayDetails({ gateway }: { gateway: TransitGatewaySummary }) {
  const { transitGatewayId: id } = gateway;
  return (
    <SpaceBetween size="l">
      <DetailsContainer
        items={[
          { label: ID_LABEL, value: <CopyableValue label={ID_LABEL} value={id} /> },
          { label: 'State', value: <VpcStateIndicator state={gateway.state} /> },
          { label: 'Owner ID', value: formatValue(gateway.ownerId) },
          { label: 'Description', value: formatValue(gateway.description) },
          { label: 'Amazon side ASN', value: formatValue(gateway.amazonSideAsn) },
          { label: 'DNS support', value: formatEnabled(gateway.dnsSupport) },
          {
            label: 'Security Group Referencing support',
            value: formatEnabled(gateway.securityGroupReferencing),
          },
          { label: 'VPN ECMP support', value: formatEnabled(gateway.vpnEcmpSupport) },
          {
            label: 'Default route table association',
            value: formatEnabled(gateway.defaultRouteTableAssociation),
          },
          {
            label: 'Association route table ID',
            value: (
              <ResourceLink
                paths={transitGatewayRouteTablePaths}
                id={gateway.associationDefaultRouteTableId}
              />
            ),
          },
          {
            label: 'Default route table propagation',
            value: formatEnabled(gateway.defaultRouteTablePropagation),
          },
          {
            label: 'Propagation route table ID',
            value: (
              <ResourceLink
                paths={transitGatewayRouteTablePaths}
                id={gateway.propagationDefaultRouteTableId}
              />
            ),
          },
          {
            label: 'Transit gateway CIDR blocks',
            value: formatValue(gateway.cidrBlocks.join(', ')),
          },
          {
            label: 'Encryption support',
            value: <VpcStateIndicator state={gateway.encryptionState} />,
          },
          { label: 'Creation time', value: formatDetailDate(gateway.creationTime) },
        ]}
      />
      <DetailTabs
        ariaLabel="Transit gateway details tabs"
        tabs={[
          {
            id: 'attachments',
            label: 'Attachments',
            content: <GatewayAttachmentsTab gateway={gateway} />,
          },
          {
            id: 'vpn-connections',
            label: 'Site-to-Site VPN connections',
            content: <GatewayVpnConnectionsTab gatewayKey="transitGatewayId" gatewayId={id} />,
          },
          { id: 'flow-logs', label: 'Flow logs', content: <FlowLogsTab resourceId={id} /> },
          {
            id: 'tags',
            label: 'Tags',
            content: (
              <TagsTab resourceId={id} tags={gateway.tags} invalidates={['transit-gateways']} />
            ),
          },
        ]}
      />
    </SpaceBetween>
  );
}

export function TransitGatewayDetailPage() {
  const { transitGatewayId = '' } = useParams();
  const navigate = useNavigate();
  const gateway = useTransitGateway(transitGatewayId);
  const actions = useTransitGatewayActions(() => navigate(transitGatewayPaths.list));
  return (
    <ResourceDetailLayout
      id={transitGatewayId}
      resourceType="transit gateway"
      query={gateway}
      listHref={transitGatewayPaths.list}
      listTitle="Transit gateways"
      actions={<ResourceActions resource={gateway.data} actions={actions} />}
    >
      {(loadedGateway) => <TransitGatewayDetails gateway={loadedGateway} />}
    </ResourceDetailLayout>
  );
}
