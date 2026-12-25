import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { saveFailure } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormModal } from '../../../components/FormModal';
import { changedFields } from '../../../utils/changed-fields';
import { useFormFlash } from '../../../shell/use-form-flash';
import {
  DEFAULT_MODEL_KEY,
  formatRequestModels,
  hasRequestModelsErrors,
  type RequestModelRow,
  requestModelsValuesOf,
  toRequestModelsInput,
  validateRequestModels,
} from './request-models-model';
import { useLoadedRoute, useSetRequestModels, useWebSocketModels } from './websocket-queries';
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
  const flash = useFormFlash('apigateway-websocket-api-request-models-modal');
  const models = useWebSocketModels(apiId);
  const setRequestModels = useSetRequestModels(apiId);
  const { loadedRoute, hasChanged, reloadAfter } = useLoadedRoute(apiId, route);
  const [opened] = useState(() => requestModelsValuesOf(route));
  const [values, setValues] = useState(opened);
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
    if (!hasChanged && Object.keys(changedFields(opened, values)).length === 0) {
      onDismiss();
      return;
    }
    const { modelSelectionExpression, requestModels } = loadedRoute;
    const input = {
      ...toRequestModelsInput(values),
      loaded: { modelSelectionExpression, requestModels },
    };
    setRequestModels.mutate(
      { routeId: route.id, input },
      {
        onSuccess: () => {
          flash.reportSuccess(
            `Successfully updated the request models of route ${route.routeKey}.`,
          );
          onDismiss();
        },
        onError: (error) => void reloadAfter(error),
      },
    );
  }

  return (
    <FormModal
      size="large"
      header={`Edit request models of ${route.routeKey}`}
      saving={setRequestModels.isPending}
      error={saveFailure(
        setRequestModels.error,
        `Failed to update the request models of route ${route.routeKey}`,
      )}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        {hasChanged && (
          <ChangedElsewhereAlert setting="The request models of this route">
            Stored now: {formatRequestModels(loadedRoute) ?? 'none'}. Saving again replaces them
            with yours.
          </ChangedElsewhereAlert>
        )}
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
    </FormModal>
  );
}
