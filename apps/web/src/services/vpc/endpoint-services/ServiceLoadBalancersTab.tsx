import Button from '@cloudscape-design/components/button';
import { useNavigate } from 'react-router-dom';

import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { BlocksTable } from '../components/BlocksTable';
import { endpointServicePaths } from '../vpc-paths';
import { loadBalancerNameOf, loadBalancerTypeOf } from './endpoint-service-format';
import { LOAD_BALANCERS_SEGMENT, LOAD_BALANCERS_TITLE } from './endpoint-service-pages';
import type { EndpointServiceSummary, ServiceLoadBalancer } from './endpoint-services-api';
import { useServiceLoadBalancers } from './endpoint-services-queries';
import { LOAD_BALANCER_COLUMNS } from './load-balancer-columns';

/** The service keeps the ARN of a load balancer that was deleted. */
function toRows(
  service: EndpointServiceSummary,
  loadBalancers: readonly ServiceLoadBalancer[],
): ServiceLoadBalancer[] {
  return service.loadBalancerArns.map(
    (arn) =>
      loadBalancers.find((candidate) => candidate.loadBalancerArn === arn) ?? {
        loadBalancerArn: arn,
        name: loadBalancerNameOf(arn),
        type: loadBalancerTypeOf(service),
        state: 'deleted',
        vpcId: null,
        ipAddressType: null,
        availabilityZones: [],
        endpointServiceId: service.serviceId,
      },
  );
}

/** The "Load balancers" tab of an endpoint service. */
export function ServiceLoadBalancersTab({ service }: { service: EndpointServiceSummary }) {
  const navigate = useNavigate();
  const { data, error, isPending, refetch } = useServiceLoadBalancers();
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="load balancers"
        onRetry={() => void refetch()}
      />
    );
  }
  return (
    <BlocksTable
      title="Load balancers"
      blocks={data ? toRows(service, data) : []}
      columns={LOAD_BALANCER_COLUMNS}
      getKey={(loadBalancer) => loadBalancer.loadBalancerArn}
      loading={isPending}
      emptyTitle="No load balancers"
      emptyDescription="No load balancer receives the requests of the endpoints."
      actions={
        <Button
          onClick={() =>
            navigate(endpointServicePaths.subpage(service.serviceId, LOAD_BALANCERS_SEGMENT))
          }
        >
          {LOAD_BALANCERS_TITLE}
        </Button>
      }
    />
  );
}
