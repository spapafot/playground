import type { KeyValuePairsProps } from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate, useParams } from 'react-router-dom';

import { CertificateArn } from '../../../components/CertificateArn';
import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { formatDetailDate, formatValue, MISSING_VALUE } from '../../ec2/ec2-format';
import { lambdaPaths } from '../../lambda/lambda-paths';
import { DetailsContainer } from '../components/DetailsContainer';
import { DetailTabs } from '../components/DetailTabs';
import { EmulatorLimitAlert } from '../components/EmulatorLimitAlert';
import { CopyableVpcLink } from '../components/network-links';
import { ResourceActions } from '../components/ResourceActions';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { TagsTab } from '../components/TagsTab';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { formatEnabled } from '../vpc-format';
import { clientVpnEndpointPaths } from '../vpc-paths';
import { AuthorizationRulesTab } from './AuthorizationRulesTab';
import { useClientVpnActions } from './client-vpn-actions';
import type { ClientVpnEndpointSummary } from './client-vpn-api';
import { formatAuthentication, formatIpAddressType } from './client-vpn-format';
import { useClientVpnEndpoint } from './client-vpn-queries';
import { RoutesTab } from './RoutesTab';
import { SecurityGroupsTab } from './SecurityGroupsTab';
import { TargetNetworksTab } from './TargetNetworksTab';

function copyable(label: string, value: string | null): KeyValuePairsProps.Item {
  return { label, value: value ? <CopyableValue label={label} value={value} /> : MISSING_VALUE };
}

function certificate(label: string, arn: string | null): KeyValuePairsProps.Item {
  return { label, value: <CertificateArn label={label} arn={arn} /> };
}

function HandlerLink({ functionArn }: { functionArn: string | null }) {
  if (functionArn === null) return <>{MISSING_VALUE}</>;
  const functionName = functionArn.split(':function:')[1] ?? '';
  return <RouterLink href={lambdaPaths.function(functionName)}>{functionArn}</RouterLink>;
}

function toItems(endpoint: ClientVpnEndpointSummary): KeyValuePairsProps.Item[] {
  const { connectionLog } = endpoint;
  return [
    copyable('Client VPN endpoint ID', endpoint.clientVpnEndpointId),
    { label: 'State', value: <VpcStateIndicator state={endpoint.state} /> },
    { label: 'Description', value: formatValue(endpoint.description) },
    copyable('DNS name', endpoint.dnsName),
    { label: 'Client IPv4 CIDR', value: formatValue(endpoint.clientCidrBlock) },
    {
      label: 'Endpoint IP address type',
      value: formatIpAddressType(endpoint.endpointIpAddressType),
    },
    { label: 'Traffic IP address type', value: formatIpAddressType(endpoint.trafficIpAddressType) },
    { label: 'VPC ID', value: <CopyableVpcLink vpcId={endpoint.vpcId} /> },
    certificate('Server certificate ARN', endpoint.serverCertificateArn),
    { label: 'Authentication', value: formatAuthentication(endpoint) },
    certificate('Client certificate ARN', endpoint.clientCertificateArn),
    copyable('SAML provider ARN', endpoint.samlProviderArn),
    { label: 'Connection logging', value: formatEnabled(connectionLog !== null) },
    {
      label: 'CloudWatch Logs log group',
      value: connectionLog ? (
        <RouterLink href={cloudwatchPaths.logGroup(connectionLog.logGroupName)}>
          {connectionLog.logGroupName}
        </RouterLink>
      ) : (
        MISSING_VALUE
      ),
    },
    { label: 'CloudWatch Logs log stream', value: formatValue(connectionLog?.logStreamName) },
    {
      label: 'Client connect handler ARN',
      value: <HandlerLink functionArn={endpoint.clientConnectHandlerArn} />,
    },
    { label: 'DNS servers', value: endpoint.dnsServers.join(', ') || MISSING_VALUE },
    { label: 'Transport protocol', value: formatValue(endpoint.transportProtocol?.toUpperCase()) },
    { label: 'VPN port', value: endpoint.vpnPort },
    { label: 'Split-tunnel', value: formatEnabled(endpoint.splitTunnel) },
    { label: 'Session timeout hours', value: endpoint.sessionTimeoutHours },
    {
      label: 'Disconnect on session timeout',
      value: formatEnabled(endpoint.disconnectOnSessionTimeout),
    },
    { label: 'Client login banner', value: endpoint.loginBanner ?? 'Disabled' },
    { label: 'Client Route Enforcement', value: formatEnabled(endpoint.clientRouteEnforcement) },
    { label: 'Creation time', value: formatDetailDate(endpoint.createdAt) },
  ];
}

function ClientVpnEndpointDetails({ endpoint }: { endpoint: ClientVpnEndpointSummary }) {
  return (
    <SpaceBetween size="l">
      <EmulatorLimitAlert limit="client-vpn" />
      <DetailsContainer items={toItems(endpoint)} />
      <DetailTabs
        ariaLabel="Client VPN endpoint details tabs"
        tabs={[
          {
            id: 'target-networks',
            label: 'Target network associations',
            content: <TargetNetworksTab endpoint={endpoint} />,
          },
          {
            id: 'security-groups',
            label: 'Security groups',
            content: <SecurityGroupsTab endpoint={endpoint} />,
          },
          {
            id: 'authorization-rules',
            label: 'Authorization rules',
            content: <AuthorizationRulesTab endpoint={endpoint} />,
          },
          {
            id: 'route-table',
            label: 'Route table',
            content: <RoutesTab endpoint={endpoint} />,
          },
          {
            id: 'tags',
            label: 'Tags',
            content: (
              <TagsTab
                resourceId={endpoint.clientVpnEndpointId}
                tags={endpoint.tags}
                invalidates={['client-vpn-endpoints']}
              />
            ),
          },
        ]}
      />
    </SpaceBetween>
  );
}

export function ClientVpnEndpointDetailPage() {
  const { clientVpnEndpointId = '' } = useParams();
  const navigate = useNavigate();
  const endpoint = useClientVpnEndpoint(clientVpnEndpointId);
  const actions = useClientVpnActions(() => navigate(clientVpnEndpointPaths.list));
  return (
    <ResourceDetailLayout
      id={clientVpnEndpointId}
      resourceType="Client VPN endpoint"
      query={endpoint}
      listHref={clientVpnEndpointPaths.list}
      listTitle="Client VPN endpoints"
      actions={<ResourceActions resource={endpoint.data} actions={actions} />}
    >
      {(loaded) => <ClientVpnEndpointDetails endpoint={loaded} />}
    </ResourceDetailLayout>
  );
}
