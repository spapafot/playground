import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { REST_METHODS } from '../apigateway-format';
import { apigatewayPaths } from '../apigateway-paths';
import { useCreateMethod, useRestResources } from '../apigateway-queries';
import type { RestResource } from '../apigateway-types';
import {
  buildMethodIntegration,
  createDefaultMethodValues,
  hasErrors,
  validateCreateMethod,
  type CreateMethodErrors,
  type CreateMethodValues,
} from './rest-api-model';
import { IntegrationFields } from '../rest-method/IntegrationFields';

function toOption(value: string) {
  return { value, label: value };
}

interface CreateMethodFormProps {
  apiId: string;
  resource: RestResource;
}

function CreateMethodForm({ apiId, resource }: CreateMethodFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createMethod = useCreateMethod(apiId, resource.id);
  const [values, setValues] = useState<CreateMethodValues>(createDefaultMethodValues);
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const errors: CreateMethodErrors = hasSubmitted ? validateCreateMethod(values) : {};
  const existingMethods = new Set(resource.methods.map((method) => method.httpMethod));
  const methodOptions = REST_METHODS.map((method) => ({
    ...toOption(method),
    disabled: existingMethods.has(method),
    description: existingMethods.has(method) ? 'Already exists on this resource' : undefined,
  }));

  function change(changes: Partial<CreateMethodValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    const { httpMethod } = values;
    if (!httpMethod || hasErrors(validateCreateMethod(values))) return;
    createMethod.mutate(
      { httpMethod, integration: buildMethodIntegration(values) },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Method ${httpMethod} created on ${resource.path}.`,
          });
          navigate(apigatewayPaths.restMethod(apiId, resource.id, httpMethod));
        },
        onError: (error) => reportError(error, 'Failed to create method'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" description={`Resource: ${resource.path}`}>
            Create method
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create method"
            isSubmitting={createMethod.isPending}
            onCancel={() => navigate(apigatewayPaths.restResource(apiId, resource.id))}
          />
        }
      >
        <Container header={<Header variant="h2">Method details</Header>}>
          <SpaceBetween size="l">
            <FormField label="Method type" errorText={errors.httpMethod}>
              <Select
                selectedOption={values.httpMethod ? toOption(values.httpMethod) : null}
                options={methodOptions}
                placeholder="Select method type"
                ariaLabel="Method type"
                onChange={({ detail }) =>
                  change({ httpMethod: detail.selectedOption.value ?? null })
                }
              />
            </FormField>
            <IntegrationFields values={values} errors={errors} onChange={change} />
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}

/** Built without a capture, from the console's Create method page. */
export function CreateMethodPage() {
  const { apiId = '', resourceId = '' } = useParams();
  const { data: resources, error, isPending, refetch } = useRestResources(apiId);

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="resources" onRetry={() => void refetch()} />
    );
  }
  if (isPending) {
    return <LoadingState text="Loading resource" />;
  }
  const resource = resources.find((candidate) => candidate.id === resourceId);
  if (!resource) {
    return (
      <NotFoundState
        title="Resource not found"
        message={`The resource ${resourceId} does not exist in this API.`}
        backHref={apigatewayPaths.restResources(apiId)}
        backText="Back to resources"
      />
    );
  }
  return <CreateMethodForm apiId={apiId} resource={resource} />;
}
