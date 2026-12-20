import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import {
  DEFAULT_MODEL_KEY,
  hasRequestModelsErrors,
  type RequestModelRow,
  requestModelsValuesOf,
  toRequestModelsInput,
  validateRequestModels,
} from './request-models-model';
import { useSetRequestModels, useWebSocketModels } from './websocket-queries';
import type { WebSocketRoute } from './websocket-types';

/**
 * Built without a capture: the models a route checks each message against, picked by the model
 * selection expression. Mount it only while open.
 */
export function RequestModelsModal({
  apiId,
  route,
  onDismiss,
}: {
  apiId: string;
  route: WebSocketRoute;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const models = useWebSocketModels(apiId);
  const setRequestModels = useSetRequestModels(apiId);
  const [values, setValues] = useState(() => requestModelsValuesOf(route));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateRequestModels(values);
  const shownErrors = hasSubmitted ? errors : { models: [] };
  const options = (models.data ?? []).map((model) => ({
    value: model.name,
    label: model.name,
    description: model.description ?? undefined,
  }));
  let statusType: 'loading' | 'error' | 'finished' = 'finished';
  if (models.isPending) statusType = 'loading';
  else if (models.isError) statusType = 'error';

  function changeRow(index: number, changes: Partial<RequestModelRow>): void {
    setValues((current) => ({
      ...current,
      models: current.models.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...changes } : row,
      ),
    }));
  }

  function addRow(): void {
    setValues((current) => {
      const hasDefault = current.models.some((row) => row.key.trim() === DEFAULT_MODEL_KEY);
      // The first model of a route covers every message; later ones need a key of their own
      const key = hasDefault ? '' : DEFAULT_MODEL_KEY;
      return { ...current, models: [...current.models, { key, modelName: '' }] };
    });
  }

  function save(): void {
    setHasSubmitted(true);
    if (hasRequestModelsErrors(errors)) return;
    setRequestModels.mutate(
      { routeId: route.id, input: toRequestModelsInput(values) },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully updated the request models of route ${route.routeKey}.`,
          });
          onDismiss();
        },
        onError: (error) =>
          reportError(error, `Failed to update the request models of route ${route.routeKey}`),
      },
    );
  }

  return (
    <Modal
      visible
      size="large"
      header={`Edit request models of ${route.routeKey}`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={setRequestModels.isPending} onClick={save}>
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <Box variant="p">
          API Gateway answers a message that does not match its model with Invalid request body,
          without calling the integration. Without models, messages are not checked. Stages without
          auto-deploy use the change after their next deployment.
        </Box>
        <FormField
          label={
            <span>
              Model selection expression <i>- optional</i>
            </span>
          }
          description="Picks the model by a value of the message, such as $request.body.type. Values without a model of their own use the $default model. Leave it empty to check every message against $default."
          errorText={shownErrors.modelSelectionExpression}
        >
          <Input
            value={values.modelSelectionExpression}
            placeholder="$request.body.type"
            ariaLabel="Model selection expression"
            invalid={shownErrors.modelSelectionExpression !== undefined}
            onChange={({ detail }) =>
              setValues((current) => ({ ...current, modelSelectionExpression: detail.value }))
            }
          />
        </FormField>
        <FormField label="Request models" errorText={shownErrors.list}>
          <AttributeEditor
            items={values.models}
            addButtonText="Add model"
            removeButtonText="Remove"
            removeButtonAriaLabel={(row) => `Remove model ${row.key}`}
            empty="No request models. Messages are not checked."
            onAddButtonClick={addRow}
            onRemoveButtonClick={({ detail }) =>
              setValues((current) => ({
                ...current,
                models: current.models.filter((_row, index) => index !== detail.itemIndex),
              }))
            }
            definition={[
              {
                label: 'Model key',
                errorText: (_row, index) => shownErrors.models[index]?.key,
                control: (row, index) => (
                  <Input
                    value={row.key}
                    placeholder={DEFAULT_MODEL_KEY}
                    ariaLabel={`Model key ${index + 1}`}
                    onChange={({ detail }) => changeRow(index, { key: detail.value })}
                  />
                ),
              },
              {
                label: 'Model',
                errorText: (_row, index) => shownErrors.models[index]?.modelName,
                control: (row, index) => (
                  <Select
                    selectedOption={
                      options.find((option) => option.value === row.modelName) ?? null
                    }
                    options={options}
                    placeholder="Choose a model"
                    ariaLabel={`Model ${index + 1}`}
                    statusType={statusType}
                    loadingText="Loading models"
                    errorText="The models could not be loaded."
                    empty="No models. Create one on the Models page."
                    onChange={({ detail }) =>
                      changeRow(index, { modelName: detail.selectedOption.value ?? '' })
                    }
                  />
                ),
              },
            ]}
          />
        </FormField>
      </SpaceBetween>
    </Modal>
  );
}
