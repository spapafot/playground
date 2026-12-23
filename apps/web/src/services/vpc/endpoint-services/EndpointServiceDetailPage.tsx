import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { formatValue, MISSING_VALUE } from '../../ec2/ec2-format';
import { DetailsContainer } from '../components/DetailsContainer';
import { DetailTabs } from '../components/DetailTabs';
import { ResourceActions } from '../components/ResourceActions';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { TagsTab } from '../components/TagsTab';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { formatEndpointType, formatIpAddressType } from '../endpoints/endpoint-format';
import { formatYesNo } from '../vpc-format';
import { endpointServicePaths } from '../vpc-paths';
import { useEndpointServiceActions } from './endpoint-service-actions';
import type { EndpointServiceSummary } from './endpoint-services-api';
import { useEndpointService } from './endpoint-services-queries';
import { EndpointConnectionsTab } from './EndpointConnectionsTab';
import { ServiceLoadBalancersTab } from './ServiceLoadBalancersTab';

const ID_LABEL = 'Service ID';

function copyable(label: string, value: string | null | undefined) {
  return value ? <CopyableValue label={label} value={value} /> : MISSING_VALUE;
}

function EndpointServiceDetails({ service }: { service: EndpointServiceSummary }) {
  const { serviceId, privateDnsVerification: verification } = service;
  return (
    <SpaceBetween size="l">
      <DetailsContainer
        items={[
          { label: ID_LABEL, value: <CopyableValue label={ID_LABEL} value={serviceId} /> },
          { label: 'State', value: <VpcStateIndicator state={service.state} /> },
          { label: 'Type', value: formatEndpointType(service.serviceType) },
          { label: 'Service name', value: copyable('Service name', service.serviceName) },
          {
            label: 'Availability Zones',
            value: formatValue(service.availabilityZones.join(', ')),
          },
          { label: 'Acceptance required', value: formatYesNo(service.acceptanceRequired) },
          {
            label: 'Supported IP address types',
            value: formatValue(service.supportedIpAddressTypes.map(formatIpAddressType).join(', ')),
          },
          { label: 'Private DNS name', value: formatValue(service.privateDnsName) },
          {
            label: 'Domain verification status',
            value: <VpcStateIndicator state={verification?.state} />,
          },
          { label: 'Domain verification type', value: formatValue(verification?.type) },
          {
            label: 'Domain verification name',
            value: copyable('Domain verification name', verification?.name),
          },
          {
            label: 'Domain verification value',
            value: copyable('Domain verification value', verification?.value),
          },
        ]}
      />
      <DetailTabs
        ariaLabel="Endpoint service details tabs"
        tabs={[
          {
            id: 'load-balancers',
            label: 'Load balancers',
            content: <ServiceLoadBalancersTab service={service} />,
          },
          {
            id: 'endpoint-connections',
            label: 'Endpoint connections',
            content: <EndpointConnectionsTab service={service} />,
          },
          {
            id: 'tags',
            label: 'Tags',
            content: (
              <TagsTab
                resourceId={serviceId}
                tags={service.tags}
                invalidates={['endpoint-services']}
              />
            ),
          },
        ]}
      />
    </SpaceBetween>
  );
}

export function EndpointServiceDetailPage() {
  const { serviceId = '' } = useParams();
  const navigate = useNavigate();
  const service = useEndpointService(serviceId);
  const actions = useEndpointServiceActions(() => navigate(endpointServicePaths.list));
  return (
    <ResourceDetailLayout
      id={serviceId}
      resourceType="endpoint service"
      query={service}
      listHref={endpointServicePaths.list}
      listTitle="Endpoint services"
      actions={<ResourceActions resource={service.data} actions={actions} />}
    >
      {(loadedService) => <EndpointServiceDetails service={loadedService} />}
    </ResourceDetailLayout>
  );
}
