import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate, useParams } from 'react-router-dom';

import { CertificateArn } from '../../../components/CertificateArn';
import { CopyableValue } from '../../../components/CopyableValue';
import { formatValue } from '../../ec2/ec2-format';
import { DetailsContainer } from '../components/DetailsContainer';
import { DetailTabs } from '../components/DetailTabs';
import { ResourceActions } from '../components/ResourceActions';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { TagsTab } from '../components/TagsTab';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { GatewayVpnConnectionsTab } from '../vpn-connections/GatewayVpnConnectionsTab';
import { customerGatewayPaths } from '../vpc-paths';
import { customerGatewayActions } from './customer-gateway-actions';
import { useCustomerGateway } from './customer-gateways-queries';

const ID_LABEL = 'Customer gateway ID';

export function CustomerGatewayDetailPage() {
  const { customerGatewayId = '' } = useParams();
  const navigate = useNavigate();
  const gateway = useCustomerGateway(customerGatewayId);
  const actions = customerGatewayActions(() => navigate(customerGatewayPaths.list));
  return (
    <ResourceDetailLayout
      id={customerGatewayId}
      resourceType="customer gateway"
      query={gateway}
      listHref={customerGatewayPaths.list}
      listTitle="Customer gateways"
      actions={<ResourceActions resource={gateway.data} actions={actions} />}
    >
      {({ customerGatewayId: id, tags, ...details }) => (
        <SpaceBetween size="l">
          <DetailsContainer
            items={[
              { label: ID_LABEL, value: <CopyableValue label={ID_LABEL} value={id} /> },
              { label: 'State', value: <VpcStateIndicator state={details.state} /> },
              { label: 'Type', value: formatValue(details.type) },
              { label: 'IP address', value: formatValue(details.ipAddress) },
              { label: 'BGP ASN', value: formatValue(details.bgpAsn) },
              { label: 'Device', value: formatValue(details.deviceName) },
              { label: 'Certificate ARN', value: <CertificateArn arn={details.certificateArn} /> },
            ]}
          />
          <DetailTabs
            ariaLabel="Customer gateway details tabs"
            tabs={[
              {
                id: 'vpn-connections',
                label: 'Site-to-Site VPN connections',
                content: <GatewayVpnConnectionsTab gatewayKey="customerGatewayId" gatewayId={id} />,
              },
              {
                id: 'tags',
                label: 'Tags',
                content: (
                  <TagsTab resourceId={id} tags={tags} invalidates={['customer-gateways']} />
                ),
              },
            ]}
          />
        </SpaceBetween>
      )}
    </ResourceDetailLayout>
  );
}
