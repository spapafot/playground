import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TabsProps } from '@cloudscape-design/components/tabs';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { formatDetailDate, formatValue, MISSING_VALUE } from '../../ec2/ec2-format';
import { DetailTabs } from '../components/DetailTabs';
import { CopyableVpcLink } from '../components/network-links';
import { ResourceActions } from '../components/ResourceActions';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { TagsTab } from '../components/TagsTab';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { formatYesNo } from '../vpc-format';
import { endpointPaths, endpointServicePaths } from '../vpc-paths';
import { useEndpointActions } from './endpoint-actions';
import { endpointServiceIdOf, formatEndpointType, formatIpAddressType } from './endpoint-format';
import {
  MANAGE_POLICY,
  MANAGE_ROUTE_TABLES,
  MANAGE_SECURITY_GROUPS,
  MANAGE_SUBNETS,
} from './endpoint-pages';
import type { EndpointSummary } from './endpoints-api';
import { useEndpoint } from './endpoints-queries';
import { PolicyTab, RouteTablesTab, SecurityGroupsTab, SubnetsTab } from './EndpointTabs';

const DETAILS_COLUMNS = 4;

function DnsNames({ dnsNames }: { dnsNames: readonly string[] }) {
  if (dnsNames.length === 0) return <>{MISSING_VALUE}</>;
  return (
    <SpaceBetween size="xxs">
      {dnsNames.map((dnsName) => (
        <CopyableValue key={dnsName} label="DNS name" value={dnsName} />
      ))}
    </SpaceBetween>
  );
}

/** Gateway endpoints are routes: they have no addresses and no DNS names of their own. */
function getAddressItems(endpoint: EndpointSummary): KeyValuePairsProps.Item[] {
  if (endpoint.endpointType === 'Gateway') return [];
  const items: KeyValuePairsProps.Item[] = [
    { label: 'IP address type', value: formatIpAddressType(endpoint.ipAddressType) },
    { label: 'DNS names', value: <DnsNames dnsNames={endpoint.dnsNames} /> },
  ];
  if (endpoint.endpointType === 'Interface') {
    items.push({
      label: 'Private DNS names enabled',
      value: formatYesNo(endpoint.privateDnsEnabled),
    });
  }
  if (endpoint.endpointType === 'InstanceConnect') {
    items.push({ label: 'Preserve Client IP', value: formatYesNo(endpoint.preserveClientIp) });
  }
  return items;
}

/** An endpoint service of this account links its own page. */
function ServiceName({ serviceName }: { serviceName: string | null }) {
  if (!serviceName) return <>{MISSING_VALUE}</>;
  const serviceId = endpointServiceIdOf(serviceName);
  if (!serviceId) return <CopyableValue label="Service name" value={serviceName} />;
  return (
    <CopyableValue label="Service name" value={serviceName}>
      <RouterLink href={endpointServicePaths.details(serviceId)}>{serviceName}</RouterLink>
    </CopyableValue>
  );
}

function DetailsContainer({ endpoint }: { endpoint: EndpointSummary }) {
  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <KeyValuePairs
        columns={DETAILS_COLUMNS}
        items={[
          {
            label: 'Endpoint ID',
            value: <CopyableValue label="Endpoint ID" value={endpoint.endpointId} />,
          },
          { label: 'Status', value: <VpcStateIndicator state={endpoint.state} /> },
          { label: 'Status message', value: formatValue(endpoint.stateMessage) },
          { label: 'Creation time', value: formatDetailDate(endpoint.createdAt) },
          { label: 'Endpoint type', value: formatEndpointType(endpoint.endpointType) },
          { label: 'VPC ID', value: <CopyableVpcLink vpcId={endpoint.vpcId} /> },
          {
            label: 'Service name',
            value: <ServiceName serviceName={endpoint.serviceName} />,
          },
          ...getAddressItems(endpoint),
        ]}
      />
    </Container>
  );
}

function getTabs(endpoint: EndpointSummary): TabsProps.Tab[] {
  const isGateway = endpoint.endpointType === 'Gateway';
  const tabs: TabsProps.Tab[] = isGateway
    ? [
        {
          id: MANAGE_ROUTE_TABLES.tab,
          label: 'Route tables',
          content: <RouteTablesTab endpoint={endpoint} />,
        },
      ]
    : [
        {
          id: MANAGE_SUBNETS.tab,
          label: 'Subnets',
          content: <SubnetsTab endpoint={endpoint} />,
        },
      ];
  if (MANAGE_SECURITY_GROUPS.getMissingReason(endpoint) === undefined) {
    tabs.push({
      id: MANAGE_SECURITY_GROUPS.tab,
      label: 'Security groups',
      content: <SecurityGroupsTab endpoint={endpoint} />,
    });
  }
  if (MANAGE_POLICY.getMissingReason(endpoint) === undefined) {
    tabs.push({
      id: MANAGE_POLICY.tab,
      label: 'Policy',
      content: <PolicyTab endpoint={endpoint} />,
    });
  }
  tabs.push({
    id: 'tags',
    label: 'Tags',
    content: (
      <TagsTab
        resourceId={endpoint.endpointId}
        tags={endpoint.tags}
        invalidates={['endpoints', 'vpcs']}
      />
    ),
  });
  return tabs;
}

export function EndpointDetailPage() {
  const { endpointId = '' } = useParams();
  const navigate = useNavigate();
  const endpoint = useEndpoint(endpointId);
  const actions = useEndpointActions(() => navigate(endpointPaths.list));
  return (
    <ResourceDetailLayout
      id={endpointId}
      resourceType="endpoint"
      query={endpoint}
      listHref={endpointPaths.list}
      listTitle="Endpoints"
      actions={<ResourceActions resource={endpoint.data} actions={actions} />}
    >
      {(data) => (
        <SpaceBetween size="l">
          <DetailsContainer endpoint={data} />
          <DetailTabs ariaLabel="Endpoint details tabs" tabs={getTabs(data)} />
        </SpaceBetween>
      )}
    </ResourceDetailLayout>
  );
}
