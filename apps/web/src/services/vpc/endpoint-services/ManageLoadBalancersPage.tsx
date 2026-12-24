import { useState } from 'react';
import { useParams } from 'react-router-dom';

import type { Unchanged } from '../components/changed-values';
import { EditResourceForm } from '../components/EditResourceForm';
import { toListEditInput } from '../components/list-edit';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { endpointServicePaths } from '../vpc-paths';
import { loadBalancerTypeOf } from './endpoint-service-format';
import { LOAD_BALANCERS_TITLE } from './endpoint-service-pages';
import type { EndpointServiceSummary, UpdateEndpointServiceInput } from './endpoint-services-api';
import {
  useEndpointService,
  useServiceLoadBalancers,
  useUpdateEndpointService,
} from './endpoint-services-queries';
import { LoadBalancersTable } from './LoadBalancersTable';

function LoadBalancersForm({ service }: { service: EndpointServiceSummary }) {
  const { serviceId } = service;
  const { data: loadBalancers } = useServiceLoadBalancers();
  const [previousArns] = useState(service.loadBalancerArns);
  const [arns, setArns] = useState<readonly string[]>(previousArns);

  /** Saves the load balancers in the table; one that was deleted leaves the service. */
  function toInput(): UpdateEndpointServiceInput | null | Unchanged {
    const existingArns = (loadBalancers ?? []).map((item) => item.loadBalancerArn);
    const wantedArns = arns.filter((arn) => existingArns.includes(arn));
    if (wantedArns.length === 0) return null;
    return toListEditInput(previousArns, wantedArns, (edit) => ({ loadBalancerArns: edit }));
  }

  return (
    <EditResourceForm
      flashId={`vpc-load-balancers-${serviceId}`}
      update={useUpdateEndpointService(serviceId)}
      toInput={toInput}
      successText={`The load balancers of ${serviceId} were saved.`}
      failureHeader={`Failed to save the load balancers of ${serviceId}`}
      returnPath={endpointServicePaths.details(serviceId)}
    >
      {(showErrors) => (
        <LoadBalancersTable
          type={loadBalancerTypeOf(service)}
          serviceId={serviceId}
          selectedArns={arns}
          showErrors={showErrors}
          onChange={setArns}
        />
      )}
    </EditResourceForm>
  );
}

export function ManageLoadBalancersPage() {
  const { serviceId = '' } = useParams();
  return (
    <ResourceDetailLayout
      id={serviceId}
      heading={LOAD_BALANCERS_TITLE}
      resourceType="endpoint service"
      query={useEndpointService(serviceId)}
      listHref={endpointServicePaths.list}
      listTitle="Endpoint services"
    >
      {(service) => <LoadBalancersForm service={service} />}
    </ResourceDetailLayout>
  );
}
