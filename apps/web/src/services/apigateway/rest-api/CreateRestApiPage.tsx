import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Tiles from '@cloudscape-design/components/tiles';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { apigatewayPaths } from '../apigateway-paths';
import { useCreateRestApi } from '../apigateway-queries';
import type { IpAddressType, RestEndpointType } from '../apigateway-types';
import {
  buildCreateRestApiInput,
  changeEndpointType,
  createDefaultRestApiValues,
  ENDPOINT_TYPE_OPTIONS,
  hasErrors,
  securityPolicyOptions,
  validateCreateRestApi,
  type CreateRestApiErrors,
  type CreateRestApiValues,
} from './rest-api-model';

const NEW_API_TILE = 'NEW';

const IP_ADDRESS_TYPE_ITEMS = [
  {
    value: 'ipv4',
    label: 'IPv4',
    description: 'Supports only edge-optimized and Regional API endpoint types.',
  },
  { value: 'dualstack', label: 'Dualstack', description: 'Supports all API endpoint types.' },
];

/** Captured on a saved console page of 2026-11-14. Clone, import and example are left out. */
export function CreateRestApiPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createRestApi = useCreateRestApi();
  const [values, setValues] = useState<CreateRestApiValues>(createDefaultRestApiValues);
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const errors: CreateRestApiErrors = hasSubmitted ? validateCreateRestApi(values) : {};
  const endpointOption =
    ENDPOINT_TYPE_OPTIONS.find((option) => option.value === values.endpointType) ?? null;
  const policyOptions = securityPolicyOptions(values.endpointType).map((policy) => ({
    value: policy,
    label: policy,
  }));

  function change(changes: Partial<CreateRestApiValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors(validateCreateRestApi(values))) return;
    const input = buildCreateRestApiInput(values);
    createRestApi.mutate(input, {
      onSuccess: (restApi) => {
        notify({
          type: 'success',
          content: `Successfully created REST API ${restApi.name} (${restApi.id}).`,
        });
        navigate(apigatewayPaths.restResources(restApi.id));
      },
      onError: (error) => reportError(error, 'Failed to create REST API'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" info={<InfoLink topic="Create REST API" />}>
            Create REST API
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create API"
            isSubmitting={createRestApi.isPending}
            onCancel={() => navigate(apigatewayPaths.apis)}
          />
        }
      >
        <Container header={<Header variant="h2">API details</Header>}>
          <SpaceBetween size="l">
            <Tiles
              value={NEW_API_TILE}
              ariaLabel="Choose an API type"
              columns={2}
              items={[
                { value: NEW_API_TILE, label: 'New API', description: 'Create a new REST API.' },
              ]}
            />
            <FormField label="API name" errorText={errors.name}>
              <Input
                value={values.name}
                placeholder="My REST API"
                ariaRequired
                onChange={({ detail }) => change({ name: detail.value })}
              />
            </FormField>
            <FormField
              label={
                <>
                  Description - <i>optional</i>
                </>
              }
            >
              <Textarea
                value={values.description}
                ariaLabel="Description"
                onChange={({ detail }) => change({ description: detail.value })}
              />
            </FormField>
            <FormField
              label="Endpoint type"
              description="Regional APIs are deployed in the current AWS Region. Edge-optimized APIs route requests to the nearest CloudFront Point of Presence. Private APIs are only accessible from VPCs."
            >
              <Select
                selectedOption={endpointOption}
                options={ENDPOINT_TYPE_OPTIONS}
                ariaLabel="Endpoint type"
                onChange={({ detail }) =>
                  setValues((current) =>
                    changeEndpointType(current, detail.selectedOption.value as RestEndpointType),
                  )
                }
              />
            </FormField>
            <FormField
              label={
                <>
                  Security policy - <i>new</i>
                </>
              }
              info={<InfoLink topic="Security policy" />}
              description="Transport Layer Security (TLS) protects data in transit between a client and server. The security policy also determines the cipher suite options that clients can use with your API."
            >
              <Select
                selectedOption={
                  values.securityPolicy
                    ? { value: values.securityPolicy, label: values.securityPolicy }
                    : null
                }
                options={policyOptions}
                placeholder="Choose a security policy"
                ariaLabel="Security policy"
                onChange={({ detail }) =>
                  change({ securityPolicy: detail.selectedOption.value ?? null })
                }
              />
            </FormField>
            <FormField
              label="IP address type"
              info={<InfoLink topic="IP address type" />}
              description="Select the type of IP addresses that can invoke the default endpoint for your API."
              errorText={errors.ipAddressType}
            >
              <RadioGroup
                value={values.ipAddressType}
                items={IP_ADDRESS_TYPE_ITEMS}
                ariaLabel="IP address type"
                onChange={({ detail }) => change({ ipAddressType: detail.value as IpAddressType })}
              />
            </FormField>
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}
