import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { freshData } from '../../../api/fresh-data';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { changedFields } from '../../../utils/changed-fields';
import {
  DEFAULT_ROUTE_PATH,
  formatIntegrationTarget,
  formatRouteKey,
  ROUTE_METHODS,
  validateRoutePath,
} from '../apigateway-format';
import { apigatewayPaths } from '../apigateway-paths';
import {
  useCreateRoute,
  useHttpIntegrations,
  useHttpRoutes,
  useUpdateRoute,
} from '../apigateway-queries';
import type { HttpRoute } from '../apigateway-types';
import { useFormFlash } from '../../../shell/use-form-flash';

const METHOD_OPTIONS = ROUTE_METHODS.map((method) => ({ value: method, label: method }));
const NO_INTEGRATION_VALUE = '';
const NO_INTEGRATION_OPTION: SelectProps.Option = {
  value: NO_INTEGRATION_VALUE,
  label: 'No integration',
};

export interface RouteFormValues {
  method: string;
  path: string;
  integrationId: string | null;
}

interface RouteFormProps {
  apiId: string;
  title: string;
  submitLabel: string;
  initialValues: RouteFormValues;
  isSubmitting: boolean;
  onSubmit: (values: RouteFormValues) => void;
}

/** Built without a capture, from console conventions. */
function RouteForm({
  apiId,
  title,
  submitLabel,
  initialValues,
  isSubmitting,
  onSubmit,
}: RouteFormProps) {
  const navigate = useNavigate();
  const integrations = useHttpIntegrations(apiId);
  const [values, setValues] = useState(initialValues);
  const [showsErrors, setShowsErrors] = useState(false);
  const pathError = showsErrors ? validateRoutePath(values.path) : undefined;
  const integrationOptions: SelectProps.Option[] = [
    NO_INTEGRATION_OPTION,
    ...(integrations.data ?? []).map((integration) => ({
      value: integration.id,
      label: formatIntegrationTarget(integration),
      description: integration.id,
    })),
  ];
  const selectedIntegration =
    integrationOptions.find(
      (option) => option.value === (values.integrationId ?? NO_INTEGRATION_VALUE),
    ) ?? null;
  const isDefaultRoute = values.path.trim() === DEFAULT_ROUTE_PATH;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setShowsErrors(true);
    if (validateRoutePath(values.path)) return;
    onSubmit({ ...values, path: values.path.trim() });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">{title}</Header>}
        actions={
          <FormActions
            submitLabel={submitLabel}
            isSubmitting={isSubmitting}
            onCancel={() => navigate(apigatewayPaths.httpRoutes(apiId))}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic="Route and method" />}
                description="Routes consist of an HTTP method and a resource path. Use the ANY method to match every method, and $default as the path to catch requests that match no other route."
              >
                Route and method
              </Header>
            }
          >
            <Grid gridDefinition={[{ colspan: 3 }, { colspan: 9 }]}>
              <FormField label="Method">
                <Select
                  selectedOption={{ value: values.method, label: values.method }}
                  options={METHOD_OPTIONS}
                  disabled={isDefaultRoute}
                  ariaLabel="Method"
                  onChange={({ detail }) =>
                    setValues({ ...values, method: detail.selectedOption.value ?? 'ANY' })
                  }
                />
              </FormField>
              <FormField
                label="Path"
                errorText={pathError}
                constraintText="Path variables use braces, for example /pets/{id}. A greedy variable such as /{proxy+} matches every sub-path."
              >
                <Input
                  value={values.path}
                  placeholder="/some/path/parts"
                  ariaLabel="Path"
                  onChange={({ detail }) => setValues({ ...values, path: detail.value })}
                />
              </FormField>
            </Grid>
          </Container>
          <Container header={<Header variant="h2">Integration</Header>}>
            <FormField
              label={
                <>
                  Integration - <i>optional</i>
                </>
              }
              description="The integration that answers requests to this route."
            >
              <Select
                selectedOption={selectedIntegration}
                options={integrationOptions}
                statusType={integrations.isPending ? 'loading' : 'finished'}
                loadingText="Loading integrations"
                ariaLabel="Integration"
                onChange={({ detail }) =>
                  setValues({
                    ...values,
                    integrationId: detail.selectedOption.value || null,
                  })
                }
              />
            </FormField>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function CreateRoutePage() {
  const apiId = useParams().apiId ?? '';
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-http-api-create-route-page');
  const createRoute = useCreateRoute(apiId);

  function create(values: RouteFormValues): void {
    const routeKey = formatRouteKey(
      values.path === DEFAULT_ROUTE_PATH ? null : values.method,
      values.path,
    );
    createRoute.mutate(
      {
        method: values.method,
        path: values.path,
        integrationId: values.integrationId ?? undefined,
      },
      {
        onSuccess: () => {
          flash.reportSuccess(`Successfully created route ${routeKey}.`);
          navigate(apigatewayPaths.httpRoutes(apiId));
        },
        onError: (error) => flash.reportFailure(error, `Failed to create route ${routeKey}`),
      },
    );
  }

  return (
    <RouteForm
      apiId={apiId}
      title="Create a route"
      submitLabel="Create"
      initialValues={{ method: 'GET', path: '', integrationId: null }}
      isSubmitting={createRoute.isPending}
      onSubmit={create}
    />
  );
}

function toFormValues(route: HttpRoute): RouteFormValues {
  return { method: route.method ?? 'ANY', path: route.path, integrationId: route.integrationId };
}

/** `route` is as it was when the form was opened. */
function EditRouteForm({ apiId, route }: { apiId: string; route: HttpRoute }) {
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-http-api-edit-route-page');
  const updateRoute = useUpdateRoute(apiId);

  function save(values: RouteFormValues): void {
    const input = changedFields(toFormValues(route), values);
    if (Object.keys(input).length === 0) {
      navigate(apigatewayPaths.httpRoutes(apiId));
      return;
    }
    updateRoute.mutate(
      { routeId: route.id, input },
      {
        onSuccess: (updated) => {
          flash.reportSuccess(`Successfully updated route ${updated.routeKey}.`);
          navigate(apigatewayPaths.httpRoutes(apiId));
        },
        onError: (error) => flash.reportFailure(error, `Failed to update route ${route.routeKey}`),
      },
    );
  }

  return (
    <RouteForm
      apiId={apiId}
      title={`Edit route ${route.routeKey}`}
      submitLabel="Save"
      initialValues={toFormValues(route)}
      isSubmitting={updateRoute.isPending}
      onSubmit={save}
    />
  );
}

export function EditRoutePage() {
  const { apiId = '', routeId = '' } = useParams();
  const query = useHttpRoutes(apiId);
  const { error, refetch } = query;
  const openedWith = freshData(query);

  // A later read that fails leaves the form and what the user typed
  if (openedWith) {
    return (
      <OpenedForm openedWith={openedWith}>
        {(routes) => {
          const route = routes.find((candidate) => candidate.id === routeId);
          return route ? (
            <EditRouteForm apiId={apiId} route={route} />
          ) : (
            <NotFoundState
              title="Route not found"
              message={`The route ${routeId} does not exist or was deleted.`}
              backHref={apigatewayPaths.httpRoutes(apiId)}
              backText="Back to routes"
            />
          );
        }}
      </OpenedForm>
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="routes" onRetry={() => void refetch()} />
    );
  }
  return <LoadingState text="Loading route" />;
}
