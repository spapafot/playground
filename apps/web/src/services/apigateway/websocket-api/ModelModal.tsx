import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { JsonEditor } from '../../../components/JsonEditor';
import { changedFields } from '../../../utils/changed-fields';
import {
  DEFAULT_MODEL_SCHEMA,
  formatSchema,
  hasModelErrors,
  type ModelFormErrors,
  type ModelFormValues,
  validateModel,
} from '../rest-models/model-form-model';
import { useFormFlash } from '../../../shell/use-form-flash';
import { useCreateWebSocketModel, useUpdateWebSocketModel } from './websocket-queries';
import type { WebSocketModel } from './websocket-types';

const SCHEMA_EDITOR_HEIGHT = 300;

/**
 * Built without a capture: create a model or edit its description and schema. Mount it only
 * while open; model is the one being edited, whose name and content type stay.
 */
export function ModelModal({
  apiId,
  model,
  takenNames,
  onDismiss,
}: {
  apiId: string;
  model?: WebSocketModel;
  takenNames: readonly string[];
  onDismiss: () => void;
}) {
  const flash = useFormFlash('apigateway-websocket-api-model-modal');
  const create = useCreateWebSocketModel(apiId);
  const update = useUpdateWebSocketModel(apiId);
  const [opened] = useState<ModelFormValues>(() => ({
    name: model?.name ?? '',
    description: model?.description ?? '',
    contentType: model?.contentType ?? 'application/json',
    schema: model ? formatSchema(model.schema) : DEFAULT_MODEL_SCHEMA,
  }));
  const [values, setValues] = useState(opened);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateModel(values, model ? [] : [...takenNames]);
  const shown: ModelFormErrors = hasSubmitted ? errors : {};
  const isNew = model === undefined;

  function change(changes: Partial<ModelFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function save(): void {
    setHasSubmitted(true);
    if (hasModelErrors(errors)) return;
    const name = values.name.trim();
    const options = {
      onSuccess: () => {
        flash.reportSuccess(`Successfully ${isNew ? 'created' : 'updated'} model ${name}.`);
        onDismiss();
      },
    };
    if (model) {
      // The name and the content type have no control while editing
      const changes = changedFields(opened, values);
      if (Object.keys(changes).length === 0) onDismiss();
      else update.mutate({ modelId: model.id, input: changes }, options);
      return;
    }
    create.mutate(
      {
        name,
        description: values.description,
        contentType: values.contentType.trim(),
        schema: values.schema,
      },
      options,
    );
  }

  return (
    <FormModal
      size="large"
      header={model ? `Edit model ${model.name}` : 'Create model'}
      saveLabel={isNew ? 'Create model' : undefined}
      saving={create.isPending || update.isPending}
      error={dialogFailure(
        create.error ?? update.error,
        `Failed to ${isNew ? 'create' : 'update'} model ${values.name.trim()}`,
      )}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Name" constraintText="Letters and numbers only." errorText={shown.name}>
          <Input
            value={values.name}
            disabled={!isNew}
            ariaLabel="Name"
            invalid={shown.name !== undefined}
            onChange={({ detail }) => change({ name: detail.value })}
          />
        </FormField>
        <FormField
          label={
            <>
              Description - <i>optional</i>
            </>
          }
          errorText={shown.description}
        >
          <Textarea
            value={values.description}
            ariaLabel="Description"
            onChange={({ detail }) => change({ description: detail.value })}
          />
        </FormField>
        <FormField label="Content type" errorText={shown.contentType}>
          <Input
            value={values.contentType}
            disabled={!isNew}
            placeholder="application/json"
            ariaLabel="Content type"
            onChange={({ detail }) => change({ contentType: detail.value })}
          />
        </FormField>
        <FormField
          label="Model schema"
          description="A JSON schema (draft 4) that the messages of a route are checked against."
          errorText={shown.schema}
        >
          <JsonEditor
            value={values.schema}
            ariaLabel="Model schema"
            height={SCHEMA_EDITOR_HEIGHT}
            onChange={(schema) => change({ schema })}
          />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
