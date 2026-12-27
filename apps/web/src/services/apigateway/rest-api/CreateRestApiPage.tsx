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
import { useNavigate, useSearchParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications } from '../../../shell/notifications';
import { useImportRestApi } from '../api-import/api-import-queries';
import { EXAMPLE_REST_API_DEFINITION, validateRestDefinition } from '../api-import/import-model';
import { importWarningsNotification } from '../api-import/import-warnings';
import { RestDefinitionFields } from '../api-import/RestDefinitionFields';
import { apigatewayPaths } from '../apigateway-paths';
import { useCreateRestApi } from '../apigateway-queries';
import type { IpAddressType, RestApiDetail, RestEndpointType } from '../apigateway-types';
import { RestApiSelect } from '../usage-plans/ApiStageSelects';
import { useFormFlash } from '../../../shell/use-form-flash';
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

type ApiSource = 'new' | 'clone' | 'import' | 'example';

const SOURCE_TILES: { value: ApiSource; label: string; description: string }[] = [
  { value: 'new', label: 'New API', description: 'Create a new REST API.' },
  {
    value: 'clone',
    label: 'Clone existing API',
    description: 'Create a copy of an API in this AWS account.',
  },
  {
    value: 'import',
    label: 'Import API',
    description: 'Import an API from an OpenAPI definition.',
  },
  {
    value: 'example',
    label: 'Example API',
    description: 'Learn about API Gateway with an example API.',
  },
];

function sourceFrom(type: string | null): ApiSource {
  return SOURCE_TILES.find((tile) => tile.value === type)?.value ?? 'new';
}

const IP_ADDRESS_TYPE_ITEMS = [
  {
    value: 'ipv4',
    label: 'IPv4',
    description: 'Supports only edge-optimized and Regional API endpoint types.',
  },
  { value: 'dualstack', label: 'Dualstack', description: 'Supports all API endpoint types.' },
];

/**
 * Captured on a saved console page of 2026-11-14; the clone, import and example forms are built
 * without a capture. ?type=clone|import|example preselects a tile, as the Import buttons do.
 */
export function CreateRestApiPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const flash = useFormFlash('apigateway-rest-api-create-rest-api-page');
  const createRestApi = useCreateRestApi();
  const importRestApi = useImportRestApi();
  const [searchParams] = useSearchParams();
  const [source, setSource] = useState<ApiSource>(() => sourceFrom(searchParams.get('type')));
  const [values, setValues] = useState<CreateRestApiValues>(createDefaultRestApiValues);
  const [cloneFrom, setCloneFrom] = useState<string | null>(null);
  const [definition, setDefinition] = useState('');
  const [failOnWarnings, setFailOnWarnings] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const isDefinition = source === 'import' || source === 'example';
  const errors: CreateRestApiErrors = hasSubmitted ? validateCreateRestApi(values) : {};
  const cloneError =
    hasSubmitted && source === 'clone' && !cloneFrom ? 'Choose an API to clone.' : undefined;
  const definitionError =
    hasSubmitted && source === 'import' ? validateRestDefinition(definition) : undefined;
  const endpointOption =
    ENDPOINT_TYPE_OPTIONS.find((option) => option.value === values.endpointType) ?? null;
  const policyOptions = securityPolicyOptions(values.endpointType).map((policy) => ({
    value: policy,
    label: policy,
  }));

  function change(changes: Partial<CreateRestApiValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function openApi(restApi: RestApiDetail, verb: string): void {
    flash.reportSuccess(`Successfully ${verb} REST API ${restApi.name} (${restApi.id}).`);
    navigate(apigatewayPaths.restResources(restApi.id));
  }

  function submitDefinition(): void {
    const body = source === 'example' ? EXAMPLE_REST_API_DEFINITION : definition;
    if (source === 'import' && validateRestDefinition(body)) return;
    importRestApi.mutate(
      { body, endpointType: values.endpointType, failOnWarnings },
      {
        onSuccess: ({ api, warnings }) => {
          const warningsNotification = importWarningsNotification(warnings);
          openApi(api, 'imported');
          if (warningsNotification) notify(warningsNotification);
        },
        onError: (error) => flash.reportFailure(error, 'Failed to import REST API'),
      },
    );
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (isDefinition) {
      submitDefinition();
      return;
    }
    if (hasErrors(validateCreateRestApi(values))) return;
    if (source === 'clone' && !cloneFrom) return;
    const input = {
      ...buildCreateRestApiInput(values),
      ...(source === 'clone' && cloneFrom ? { cloneFrom } : {}),
    };
    createRestApi.mutate(input, {
      onSuccess: (restApi) => openApi(restApi, 'created'),
      onError: (error) => flash.reportFailure(error, 'Failed to create REST API'),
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
            isSubmitting={createRestApi.isPending || importRestApi.isPending}
            onCancel={() => navigate(apigatewayPaths.apis)}
          />
        }
      >
        <Container header={<Header variant="h2">API details</Header>}>
          <SpaceBetween size="l">
            <Tiles
              value={source}
              ariaLabel="Choose an API type"
              columns={2}
              items={SOURCE_TILES}
              onChange={({ detail }) => setSource(detail.value as ApiSource)}
            />
            {source === 'clone' && (
              <FormField
                label="Clone from API"
                description="The copy gets the API's resources and methods, but no stages."
                errorText={cloneError}
              >
                <RestApiSelect apiId={cloneFrom} onChange={setCloneFrom} />
              </FormField>
            )}
            {isDefinition && (
              <RestDefinitionFields
                isExample={source === 'example'}
                definition={definition}
                failOnWarnings={failOnWarnings}
                definitionError={definitionError}
                onChange={(changes) => {
                  if (changes.definition !== undefined) setDefinition(changes.definition);
                  if (changes.failOnWarnings !== undefined) {
                    setFailOnWarnings(changes.failOnWarnings);
                  }
                }}
              />
            )}
            {!isDefinition && (
              <SpaceBetween size="l">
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
              </SpaceBetween>
            )}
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
            {!isDefinition && (
              <SpaceBetween size="l">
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
                    onChange={({ detail }) =>
                      change({ ipAddressType: detail.value as IpAddressType })
                    }
                  />
                </FormField>
              </SpaceBetween>
            )}
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}
