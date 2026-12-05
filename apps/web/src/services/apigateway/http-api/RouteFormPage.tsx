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

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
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
  const { notify } = useNotifications();
  const reportError = useReportError();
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
          notify({ type: 'success', content: `Successfully created route ${routeKey}.` });
          navigate(apigatewayPaths.httpRoutes(apiId));
        },
        onError: (error) => reportError(error, `Failed to create route ${routeKey}`),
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

export function EditRoutePage() {
  const { apiId = '', routeId = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const routes = useHttpRoutes(apiId);
  const updateRoute = useUpdateRoute(apiId);

  if (routes.isPending) return <LoadingState text="Loading route" />;
  if (routes.error) {
    return (
      <ResourceErrorAlert
        error={routes.error}
        resourceLabel="routes"
        onRetry={() => void routes.refetch()}
      />
    );
  }
  const route = routes.data.find((candidate) => candidate.id === routeId);
  if (!route) {
    return (
      <NotFoundState
        title="Route not found"
        message={`The route ${routeId} does not exist or was deleted.`}
        backHref={apigatewayPaths.httpRoutes(apiId)}
        backText="Back to routes"
      />
    );
  }

  function save(values: RouteFormValues): void {
    if (!route) return;
    const integrationChanged = values.integrationId !== route.integrationId;
    updateRoute.mutate(
      {
        routeId: route.id,
        input: {
          method: values.method,
          path: values.path,
          ...(integrationChanged ? { integrationId: values.integrationId } : {}),
        },
      },
      {
        onSuccess: (updated) => {
          notify({ type: 'success', content: `Successfully updated route ${updated.routeKey}.` });
          navigate(apigatewayPaths.httpRoutes(apiId));
        },
        onError: (error) => reportError(error, `Failed to update route ${route.routeKey}`),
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
