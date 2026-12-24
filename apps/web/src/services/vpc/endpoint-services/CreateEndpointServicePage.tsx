import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { CreateResourceForm } from '../components/CreateResourceForm';
import { endpointServicePaths } from '../vpc-paths';
import {
  type EndpointServiceDraft,
  getAddressTypesError,
  NEW_ENDPOINT_SERVICE,
  selectedLoadBalancers,
  toEndpointServiceSettings,
} from './endpoint-service-form';
import { AcceptanceField, AddressTypesField, PrivateDnsFields } from './EndpointServiceFields';
import type { LoadBalancerType } from './endpoint-services-api';
import { useCreateEndpointService, useServiceLoadBalancers } from './endpoint-services-queries';
import { LoadBalancersTable } from './LoadBalancersTable';

export function CreateEndpointServicePage() {
  const { data: loadBalancers = [] } = useServiceLoadBalancers();
  const [draft, setDraft] = useState(NEW_ENDPOINT_SERVICE);
  const { loadBalancerType, loadBalancerArns, addressTypes } = draft;
  const update = (changes: Partial<EndpointServiceDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));
  const addressTypesError = getAddressTypesError(
    addressTypes,
    selectedLoadBalancers(loadBalancers, loadBalancerArns),
  );
  return (
    <CreateResourceForm
      resourceType="endpoint service"
      description="An endpoint service lets other VPCs reach your application through an endpoint, without an internet gateway or peering."
      paths={endpointServicePaths}
      namePlaceholder="my-endpoint-service-01"
      creation={useCreateEndpointService()}
      toSettings={() => toEndpointServiceSettings(draft, loadBalancers)}
      getId={(service) => service.serviceId}
      renderSections={(showErrors) => [
        <LoadBalancersTable
          key="load-balancers"
          type={loadBalancerType}
          selectedArns={loadBalancerArns}
          showErrors={showErrors}
          onChange={(arns) => update({ loadBalancerArns: arns })}
        />,
        <Container
          key="additional-settings"
          header={<Header variant="h2">Additional settings</Header>}
        >
          <SpaceBetween size="l">
            <AcceptanceField
              isRequired={draft.isAcceptanceRequired}
              onChange={(isAcceptanceRequired) => update({ isAcceptanceRequired })}
            />
            {loadBalancerType === 'network' && (
              <PrivateDnsFields
                value={draft.privateDns}
                showErrors={showErrors}
                onChange={(privateDns) => update({ privateDns })}
              />
            )}
            <AddressTypesField
              values={addressTypes}
              errorText={showErrors ? addressTypesError : undefined}
              onChange={(values) => update({ addressTypes: values })}
            />
          </SpaceBetween>
        </Container>,
      ]}
    >
      {() => (
        <FormField label="Load balancer type">
          <RadioGroup
            value={loadBalancerType}
            items={[
              {
                value: 'network',
                label: 'Network',
                description: 'For applications that interface endpoints connect to.',
              },
              {
                value: 'gateway',
                label: 'Gateway',
                description:
                  'For virtual appliances that inspect the traffic of Gateway Load Balancer endpoints.',
              },
            ]}
            onChange={({ detail }) =>
              update({
                loadBalancerType: detail.value as LoadBalancerType,
                loadBalancerArns: [],
              })
            }
          />
        </FormField>
      )}
    </CreateResourceForm>
  );
}
