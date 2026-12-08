import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import {
  ROUTE_METHODS,
  toFunctionArn,
  validateFunction,
  validateHttpUrl,
} from '../apigateway-format';
import { apigatewayPaths } from '../apigateway-paths';
import { useCreateIntegration, useHttpRoutes } from '../apigateway-queries';
import type { IntegrationInput } from '../apigateway-types';
import { LambdaFunctionField } from '../../../components/LambdaFunctionField';

type IntegrationType = 'lambda' | 'http';

const INTEGRATION_TYPE_OPTIONS: SelectProps.Option[] = [
  { value: 'lambda', label: 'Lambda function' },
  { value: 'http', label: 'HTTP URI' },
];
const METHOD_OPTIONS = ROUTE_METHODS.map((method) => ({ value: method, label: method }));
const NO_ROUTE_VALUE = '';

interface IntegrationFormValues {
  routeId: string;
  type: IntegrationType;
  functionArn: string;
  grantPermission: boolean;
  method: string;
  url: string;
}

const INITIAL_VALUES: IntegrationFormValues = {
  routeId: NO_ROUTE_VALUE,
  type: 'lambda',
  functionArn: '',
  grantPermission: true,
  method: 'ANY',
  url: '',
};

function validate(values: IntegrationFormValues): { function?: string; url?: string } {
  return values.type === 'lambda'
    ? { function: validateFunction(values.functionArn) }
    : { url: validateHttpUrl(values.url) };
}

function toIntegrationInput(values: IntegrationFormValues): IntegrationInput {
  return values.type === 'lambda'
    ? {
        type: 'lambda',
        functionArn: toFunctionArn(values.functionArn),
        grantPermission: values.grantPermission,
      }
    : { type: 'http', method: values.method, url: values.url.trim() };
}

/** Built without a capture, from console conventions. */
export function CreateIntegrationPage() {
  const apiId = useParams().apiId ?? '';
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const routes = useHttpRoutes(apiId);
  const createIntegration = useCreateIntegration(apiId);
  const [values, setValues] = useState(INITIAL_VALUES);
  const [showsErrors, setShowsErrors] = useState(false);
  const errors = showsErrors ? validate(values) : {};
  const routeOptions: SelectProps.Option[] = [
    { value: NO_ROUTE_VALUE, label: 'Do not attach to a route' },
    ...(routes.data ?? []).map((route) => ({
      value: route.id,
      label: route.routeKey,
      description: route.integrationId ? 'Replaces the current integration' : undefined,
    })),
  ];

  function change(changes: Partial<IntegrationFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setShowsErrors(true);
    const found = validate(values);
    if (found.function || found.url) return;
    createIntegration.mutate(
      { integration: toIntegrationInput(values), routeId: values.routeId || undefined },
      {
        onSuccess: (integration) => {
          notify({
            type: 'success',
            content: `Successfully created integration ${integration.id}.`,
          });
          navigate(apigatewayPaths.httpIntegrations(apiId));
        },
        onError: (error) => reportError(error, 'Failed to create integration'),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Create an integration</Header>}
        actions={
          <FormActions
            submitLabel="Create"
            isSubmitting={createIntegration.isPending}
            onCancel={() => navigate(apigatewayPaths.httpIntegrations(apiId))}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Attach this integration to a route</Header>}>
            <FormField
              label={
                <>
                  Route - <i>optional</i>
                </>
              }
              description="The route sends its requests to this integration."
            >
              <Select
                selectedOption={
                  routeOptions.find((option) => option.value === values.routeId) ?? null
                }
                options={routeOptions}
                statusType={routes.isPending ? 'loading' : 'finished'}
                loadingText="Loading routes"
                ariaLabel="Route"
                onChange={({ detail }) =>
                  change({ routeId: detail.selectedOption.value ?? NO_ROUTE_VALUE })
                }
              />
            </FormField>
          </Container>
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Integration details" />}>
                Integration details
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField label="Integration type">
                <Select
                  selectedOption={
                    INTEGRATION_TYPE_OPTIONS.find((option) => option.value === values.type) ?? null
                  }
                  options={INTEGRATION_TYPE_OPTIONS}
                  ariaLabel="Integration type"
                  onChange={({ detail }) =>
                    change({ type: detail.selectedOption.value as IntegrationType })
                  }
                />
              </FormField>
              {values.type === 'lambda' ? (
                <>
                  <LambdaFunctionField
                    value={values.functionArn}
                    errorText={errors.function}
                    onChange={(functionArn) => change({ functionArn })}
                  />
                  <Checkbox
                    checked={values.grantPermission}
                    description="API Gateway needs a resource-based permission on the function to invoke it. Without it, requests to the route fail with 500."
                    onChange={({ detail }) => change({ grantPermission: detail.checked })}
                  >
                    Grant API Gateway permission to invoke your Lambda function
                  </Checkbox>
                </>
              ) : (
                <>
                  <FormField label="HTTP method">
                    <Select
                      selectedOption={{ value: values.method, label: values.method }}
                      options={METHOD_OPTIONS}
                      ariaLabel="HTTP method"
                      onChange={({ detail }) =>
                        change({ method: detail.selectedOption.value ?? 'ANY' })
                      }
                    />
                  </FormField>
                  <FormField label="URL endpoint" errorText={errors.url}>
                    <Input
                      value={values.url}
                      placeholder="https://example.com"
                      ariaLabel="URL endpoint"
                      onChange={({ detail }) => change({ url: detail.value })}
                    />
                  </FormField>
                </>
              )}
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
