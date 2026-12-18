import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { JsonEditor } from '../../../components/JsonEditor';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { apigatewayPaths } from '../apigateway-paths';
import {
  DEFAULT_MODEL_SCHEMA,
  formatSchema,
  hasModelErrors,
  type ModelFormErrors,
  type ModelFormValues,
  validateModel,
} from './model-form-model';
import { useCreateModel, useRestModels, useUpdateModel } from './rest-models-queries';
import type { RestModel } from './rest-models-types';

const SCHEMA_EDITOR_HEIGHT = 360;

interface ModelFormProps {
  apiId: string;
  models: RestModel[];
  existing: RestModel | null;
}

function ModelForm({ apiId, models, existing }: ModelFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const create = useCreateModel(apiId);
  const update = useUpdateModel(apiId, existing?.name ?? '');
  const [values, setValues] = useState<ModelFormValues>(() => ({
    name: existing?.name ?? '',
    description: existing?.description ?? '',
    contentType: existing?.contentType ?? 'application/json',
    schema: existing ? formatSchema(existing.schema) : DEFAULT_MODEL_SCHEMA,
  }));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const takenNames = existing ? [] : models.map((model) => model.name);
  const errors = validateModel(values, takenNames);
  const shownErrors: ModelFormErrors = hasSubmitted ? errors : {};
  const listHref = apigatewayPaths.restModels(apiId);

  function change(changes: Partial<ModelFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasModelErrors(errors)) return;
    const name = values.name.trim();
    const onSuccess = () => {
      notify({
        type: 'success',
        content: existing
          ? `Successfully updated model ${name}.`
          : `Successfully created model ${name}.`,
      });
      navigate(listHref);
    };
    if (existing) {
      update.mutate(
        { description: values.description, schema: values.schema },
        { onSuccess, onError: (error) => reportError(error, 'Failed to update the model') },
      );
      return;
    }
    create.mutate(
      {
        name,
        description: values.description,
        contentType: values.contentType.trim(),
        schema: values.schema,
      },
      { onSuccess, onError: (error) => reportError(error, 'Failed to create the model') },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1">{existing ? `Edit model ${existing.name}` : 'Create model'}</Header>
        }
        actions={
          <FormActions
            submitLabel={existing ? 'Save changes' : 'Create model'}
            isSubmitting={create.isPending || update.isPending}
            onCancel={() => navigate(listHref)}
          />
        }
      >
        <Container header={<Header variant="h2">Model details</Header>}>
          <SpaceBetween size="l">
            <FormField
              label="Name"
              constraintText="Letters and numbers only."
              errorText={shownErrors.name}
            >
              <Input
                value={values.name}
                disabled={existing !== null}
                ariaLabel="Name"
                onChange={({ detail }) => change({ name: detail.value })}
              />
            </FormField>
            <FormField
              label={
                <>
                  Description - <i>optional</i>
                </>
              }
              errorText={shownErrors.description}
            >
              <Textarea
                value={values.description}
                ariaLabel="Description"
                onChange={({ detail }) => change({ description: detail.value })}
              />
            </FormField>
            <FormField label="Content type" errorText={shownErrors.contentType}>
              <Input
                value={values.contentType}
                disabled={existing !== null}
                placeholder="application/json"
                ariaLabel="Content type"
                onChange={({ detail }) => change({ contentType: detail.value })}
              />
            </FormField>
            <FormField
              label="Model schema"
              description="A JSON schema (draft 4) that request and response bodies are checked against."
              errorText={shownErrors.schema}
            >
              <JsonEditor
                value={values.schema}
                ariaLabel="Model schema"
                height={SCHEMA_EDITOR_HEIGHT}
                onChange={(schema) => change({ schema })}
              />
            </FormField>
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}

function ModelFormContent({ apiId, modelName }: { apiId: string; modelName?: string }) {
  const { data: models, error, isPending, refetch } = useRestModels(apiId);
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="models" onRetry={() => void refetch()} />
    );
  }
  if (isPending) return <LoadingState text="Loading models" />;
  const existing =
    modelName === undefined ? null : (models.find((model) => model.name === modelName) ?? null);
  if (modelName !== undefined && !existing) {
    return (
      <NotFoundState
        title="Model not found"
        message={`The model ${modelName} does not exist in this API.`}
        backHref={apigatewayPaths.restModels(apiId)}
        backText="Back to models"
      />
    );
  }
  return <ModelForm apiId={apiId} models={models} existing={existing} />;
}

/** Built without a capture: Create model and Edit model. */
export function ModelFormPage() {
  const { apiId = '', modelName } = useParams();
  return <ModelFormContent apiId={apiId} modelName={modelName} />;
}
