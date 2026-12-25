import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { NameTagField, TagsContainer } from '../components/NameAndTagsFields';
import { useFormFlash } from '../../../shell/use-form-flash';
import { useNameAndTags } from '../components/use-name-and-tags';
import { useVpcSubnets } from '../subnets/subnets-queries';
import { endpointPaths, VPC_SEARCH_PARAMS } from '../vpc-paths';
import { useVpc } from '../vpcs/vpcs-queries';
import {
  EMPTY_ENDPOINT_DRAFT,
  type EndpointCategory,
  type EndpointDraft,
  type EndpointErrors,
  endpointTypeOf,
  hasEndpointErrors,
  takesIpv4Addresses,
  toCreateInput,
  validateEndpoint,
} from './endpoint-form';
import {
  IpAddressTypeContainer,
  NetworkSettingsContainer,
  SecurityGroupsContainer,
  SingleSubnetContainer,
} from './EndpointNetworkContainer';
import type { EndpointService } from './endpoints-api';
import { useCreateEndpoint } from './endpoints-queries';
import { OtherServiceContainer } from './OtherServiceContainer';
import { PolicyContainer } from './PolicyContainer';
import { RouteTablesTable } from './RouteTablesTable';
import { ServicesTable } from './ServicesTable';
import { ZoneSubnetsTable } from './ZoneSubnetsTable';

const CATEGORY_ITEMS: ReadonlyArray<{
  value: EndpointCategory;
  label: string;
  description: string;
}> = [
  {
    value: 'aws-services',
    label: 'AWS services',
    description: 'Connect to services provided by Amazon.',
  },
  {
    value: 'instance-connect',
    label: 'EC2 Instance Connect Endpoint',
    description: 'Connect to instances in private subnets without a public IPv4 address.',
  },
  {
    value: 'other-services',
    label: 'Endpoint services that use NLBs and GWLBs',
    description: 'Find an endpoint service by its name.',
  },
];

const NO_ERRORS: EndpointErrors = { ipv4Addresses: {} };

export function CreateEndpointPage() {
  const navigate = useNavigate();
  const flash = useFormFlash('vpc-create-endpoint');
  const createEndpoint = useCreateEndpoint();
  const nameAndTags = useNameAndTags();
  const [searchParams] = useSearchParams();
  const requestedService = searchParams.get(VPC_SEARCH_PARAMS.serviceName) ?? '';
  const [draft, setDraft] = useState<EndpointDraft>({
    ...EMPTY_ENDPOINT_DRAFT,
    category: requestedService ? 'other-services' : EMPTY_ENDPOINT_DRAFT.category,
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const vpc = useVpc(draft.vpcId ?? '');
  const subnets = useVpcSubnets(draft.vpcId ?? undefined, { enabled: draft.vpcId !== null });
  const errors = validateEndpoint(draft, vpc.data, subnets.data ?? []);
  const shownErrors = hasSubmitted ? errors : NO_ERRORS;
  const type = endpointTypeOf(draft);

  const update = (changes: Partial<EndpointDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  /** The service decides the zones and the address types, so those choices start over. */
  const selectService = (service: EndpointService | null) =>
    update({ service, subnets: [], ipAddressType: 'ipv4' });

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (createEndpoint.isPending || hasEndpointErrors(errors) || !nameAndTags.isValid) return;
    createEndpoint.mutate(toCreateInput(draft, nameAndTags.toInput()), {
      onSuccess: ({ endpointId }) => {
        flash.reportSuccess(`Endpoint ${endpointId} was created.`);
        navigate(endpointPaths.details(endpointId));
      },
      onError: (error) => flash.reportFailure(error, 'Failed to create endpoint'),
    });
  }

  const settings = { draft, errors: shownErrors, onChange: update };
  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Create endpoint" />}
            description="An endpoint connects your VPC privately to a service, without an internet gateway, a NAT gateway or public IP addresses."
          >
            Create endpoint
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create endpoint"
            isSubmitting={createEndpoint.isPending}
            onCancel={() => navigate(endpointPaths.list)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header variant="h2" description="Specify a name and select the type of endpoint.">
                Endpoint settings
              </Header>
            }
          >
            <SpaceBetween size="l">
              <NameTagField
                form={nameAndTags}
                showErrors={hasSubmitted}
                placeholder="my-endpoint-01"
              />
              <FormField label="Type" description="Select a category.">
                <RadioGroup
                  value={draft.category}
                  items={[...CATEGORY_ITEMS]}
                  onChange={({ detail }) => {
                    selectService(null);
                    update({ category: detail.value as EndpointCategory });
                  }}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          {draft.category === 'aws-services' && (
            <ServicesTable
              selected={draft.service}
              errorText={shownErrors.service}
              onChange={selectService}
            />
          )}
          {draft.category === 'other-services' && (
            <OtherServiceContainer
              service={draft.service}
              initialServiceName={requestedService}
              errorText={shownErrors.service && 'Enter a service name and verify it.'}
              onChange={selectService}
            />
          )}
          <NetworkSettingsContainer {...settings} />
          {type === 'Gateway' && (
            <RouteTablesTable
              vpcId={draft.vpcId}
              selectedIds={draft.routeTableIds}
              onChange={(routeTableIds) => update({ routeTableIds })}
            />
          )}
          {type === 'Interface' && (
            <ZoneSubnetsTable
              vpcId={draft.vpcId}
              choices={draft.subnets}
              serviceZones={draft.service?.availabilityZones}
              addressErrors={takesIpv4Addresses(draft) ? shownErrors.ipv4Addresses : undefined}
              errorText={shownErrors.subnets}
              onChange={(choices) => update({ subnets: choices })}
            />
          )}
          {(type === 'GatewayLoadBalancer' || type === 'InstanceConnect') && (
            <SingleSubnetContainer {...settings} />
          )}
          {type !== null && type !== 'Gateway' && <IpAddressTypeContainer {...settings} />}
          {(type === 'Interface' || type === 'InstanceConnect') && (
            <SecurityGroupsContainer {...settings} />
          )}
          {draft.service?.supportsPolicy && (type === 'Gateway' || type === 'Interface') && (
            <PolicyContainer
              endpointType={type}
              policy={draft.policy}
              errorText={shownErrors.policy}
              onChange={(policy) => update({ policy })}
            />
          )}
          <TagsContainer form={nameAndTags} showErrors={hasSubmitted} />
        </SpaceBetween>
      </Form>
    </form>
  );
}
