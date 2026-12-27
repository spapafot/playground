import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { freshData } from '../../../api/fresh-data';
import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { apigatewayPaths } from '../apigateway-paths';
import { useRestResources } from '../apigateway-queries';
import type { RestResource } from '../apigateway-types';
import { useFormFlash } from '../../../shell/use-form-flash';
import {
  ANY_METHOD,
  buildCorsInput,
  type CorsFormErrors,
  type CorsFormValues,
  createCorsValues,
  describeCorsChanges,
  hasCorsErrors,
  listedMethods,
  validateCors,
} from './cors-form-model';
import {
  type CorsGatewayResponse,
  type CorsSettings,
  type EnableCorsResult,
  restCorsKey,
  useEnableCors,
  useRestCors,
} from './rest-cors-api';

const OPTIONS_METHOD = 'OPTIONS';
const OPTIONS_DESCRIPTION =
  'The OPTIONS method answers preflight requests, so it is always included.';
const GATEWAY_RESPONSES: { value: CorsGatewayResponse; label: string }[] = [
  { value: 'DEFAULT_4XX', label: 'Default 4XX' },
  { value: 'DEFAULT_5XX', label: 'Default 5XX' },
];

function toggle<Value>(list: Value[], value: Value, checked: boolean): Value[] {
  return checked ? [...list, value] : list.filter((item) => item !== value);
}

function successMessage(path: string, result: EnableCorsResult): string {
  const done = `Successfully enabled CORS on ${path}.`;
  if (result.proxyMethods.length === 0) return done;
  const proxy =
    result.proxyMethods.length === 1 ? 'uses a proxy integration' : 'use proxy integrations';
  return `${done} ${result.proxyMethods.join(', ')} ${proxy}, so the backend has to send the CORS headers itself.`;
}

interface EnableCorsFormProps {
  apiId: string;
  resource: RestResource;
  /** Null for a resource without CORS. It stays the same while the form is open. */
  openedWith: CorsSettings | null;
}

function EnableCorsForm({ apiId, resource, openedWith }: EnableCorsFormProps) {
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-rest-cors-enable-cors-form');
  const enable = useEnableCors(apiId, resource.id);
  const resourceMethods = resource.methods.map((method) => method.httpMethod);
  const listed = listedMethods(resourceMethods);
  const {
    state: loaded,
    hasChanged,
    reloadAfter,
  } = useLoadedState(restCorsKey(apiId, resource.id), openedWith);
  const [values, setValues] = useState<CorsFormValues>(() =>
    createCorsValues(resourceMethods, openedWith),
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateCors(values);
  const shownErrors: CorsFormErrors = hasSubmitted ? errors : {};
  const resourceHref = apigatewayPaths.restResource(apiId, resource.id);

  function change(changes: Partial<CorsFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasCorsErrors(errors)) return;
    enable.mutate(buildCorsInput(values, listed, loaded), {
      onSuccess: (result) => {
        flash.reportSuccess(successMessage(resource.path, result));
        navigate(resourceHref);
      },
      onError: (error) => {
        if (!reloadAfter(error)) {
          flash.reportFailure(error, `Failed to enable CORS on ${resource.path}`);
        }
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" description={`Resource: ${resource.path}`}>
            Enable CORS
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={enable.isPending}
            onCancel={() => navigate(resourceHref)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">CORS settings</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Gateway responses"
                description="Adds the CORS headers to API Gateway's own error answers, such as a refused authorization."
              >
                <SpaceBetween size="xxs">
                  {GATEWAY_RESPONSES.map((response) => (
                    <Checkbox
                      key={response.value}
                      checked={values.gatewayResponses.includes(response.value)}
                      onChange={({ detail }) =>
                        change({
                          gatewayResponses: toggle(
                            values.gatewayResponses,
                            response.value,
                            detail.checked,
                          ),
                        })
                      }
                    >
                      {response.label}
                    </Checkbox>
                  ))}
                </SpaceBetween>
              </FormField>
              <FormField
                label="Access-Control-Allow-Methods"
                description={
                  resourceMethods.includes(ANY_METHOD)
                    ? `${OPTIONS_DESCRIPTION} The ANY method of this resource answers every other method.`
                    : OPTIONS_DESCRIPTION
                }
              >
                <SpaceBetween size="xxs">
                  <Checkbox checked disabled>
                    {OPTIONS_METHOD}
                  </Checkbox>
                  {listed.map((method) => (
                    <Checkbox
                      key={method}
                      checked={values.methods.includes(method)}
                      onChange={({ detail }) =>
                        change({ methods: toggle(values.methods, method, detail.checked) })
                      }
                    >
                      {method}
                    </Checkbox>
                  ))}
                </SpaceBetween>
              </FormField>
              <FormField label="Access-Control-Allow-Headers" errorText={shownErrors.allowHeaders}>
                <Input
                  value={values.allowHeaders}
                  ariaLabel="Access-Control-Allow-Headers"
                  onChange={({ detail }) => change({ allowHeaders: detail.value })}
                />
              </FormField>
              <FormField label="Access-Control-Allow-Origin" errorText={shownErrors.allowOrigin}>
                <Input
                  value={values.allowOrigin}
                  ariaLabel="Access-Control-Allow-Origin"
                  onChange={({ detail }) => change({ allowOrigin: detail.value })}
                />
              </FormField>
              <ExpandableSection headerText="Additional settings">
                <SpaceBetween size="l">
                  <FormField
                    label={
                      <>
                        Access-Control-Expose-Headers - <i>optional</i>
                      </>
                    }
                    errorText={shownErrors.exposeHeaders}
                  >
                    <Input
                      value={values.exposeHeaders}
                      ariaLabel="Access-Control-Expose-Headers"
                      onChange={({ detail }) => change({ exposeHeaders: detail.value })}
                    />
                  </FormField>
                  <FormField
                    label={
                      <>
                        Access-Control-Max-Age - <i>optional</i>
                      </>
                    }
                    description="How long, in seconds, browsers can cache the preflight answer."
                    errorText={shownErrors.maxAge}
                  >
                    <Input
                      value={values.maxAge}
                      type="number"
                      inputMode="numeric"
                      ariaLabel="Access-Control-Max-Age"
                      onChange={({ detail }) => change({ maxAge: detail.value })}
                    />
                  </FormField>
                  <FormField errorText={shownErrors.allowCredentials}>
                    <Checkbox
                      checked={values.allowCredentials}
                      onChange={({ detail }) => change({ allowCredentials: detail.checked })}
                    >
                      Access-Control-Allow-Credentials
                    </Checkbox>
                  </FormField>
                </SpaceBetween>
              </ExpandableSection>
            </SpaceBetween>
          </Container>
          {hasChanged && (
            <ChangedElsewhereAlert setting={`The methods or CORS settings of ${resource.path}`}>
              {describeCorsChanges(openedWith, loaded)} The methods above are the ones that the
              resource has now. Save again to replace the new settings.
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture: the console's Enable CORS page for one resource. */
export function EnableCorsPage() {
  const { apiId = '', resourceId = '' } = useParams();
  const resourcesQuery = useRestResources(apiId);
  const corsQuery = useRestCors(apiId, resourceId);
  const { data: resources } = resourcesQuery;
  const openedWith = freshData(corsQuery);
  const resource = resources?.find((candidate) => candidate.id === resourceId);
  // A later read that fails leaves the form and what the user typed
  if (resource && openedWith !== undefined) {
    return (
      <OpenedForm openedWith={openedWith}>
        {(opened) => <EnableCorsForm apiId={apiId} resource={resource} openedWith={opened} />}
      </OpenedForm>
    );
  }
  const failedQuery = [resourcesQuery, corsQuery].find((query) => query.error);
  if (failedQuery?.error) {
    return (
      <ResourceErrorAlert
        error={failedQuery.error}
        resourceLabel="resources"
        onRetry={() => void failedQuery.refetch()}
      />
    );
  }
  if (resources && !resource) {
    return (
      <NotFoundState
        title="Resource not found"
        message={`The resource ${resourceId} does not exist in this API.`}
        backHref={apigatewayPaths.restResources(apiId)}
        backText="Back to resources"
      />
    );
  }
  return <LoadingState text="Loading resource" />;
}
