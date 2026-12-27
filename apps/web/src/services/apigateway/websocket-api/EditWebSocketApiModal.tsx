import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { changedFields } from '../../../utils/changed-fields';
import { useFormFlash } from '../../../shell/use-form-flash';
import {
  API_KEY_SELECTION_EXPRESSIONS,
  hasErrors,
  validateApiName,
  validateRouteSelectionExpression,
} from './websocket-model';
import { useUpdateWebSocketApi } from './websocket-queries';
import type { WebSocketApiDetail } from './websocket-types';

interface EditWebSocketApiModalProps {
  api: WebSocketApiDetail;
  onDismiss: () => void;
}

/** Built without a capture: the API details the console edits under API settings. */
export function EditWebSocketApiModal({ api, onDismiss }: EditWebSocketApiModalProps) {
  const flash = useFormFlash('apigateway-websocket-api-edit-web-socket-api-modal');
  const updateApi = useUpdateWebSocketApi(api.id);
  const [opened] = useState({
    name: api.name,
    description: api.description ?? '',
    routeSelectionExpression: api.routeSelectionExpression,
    apiKeySelectionExpression: api.apiKeySelectionExpression,
  });
  const [name, setName] = useState(api.name);
  const [description, setDescription] = useState(api.description ?? '');
  const [expression, setExpression] = useState(api.routeSelectionExpression);
  const [apiKeyExpression, setApiKeyExpression] = useState(api.apiKeySelectionExpression);
  const [showErrors, setShowErrors] = useState(false);
  const errors = {
    name: validateApiName(name),
    routeSelectionExpression: validateRouteSelectionExpression(expression),
  };

  function submit(): void {
    setShowErrors(true);
    if (hasErrors(errors)) return;
    const changes = changedFields(opened, {
      name: name.trim(),
      description: description.trim(),
      routeSelectionExpression: expression.trim(),
      apiKeySelectionExpression: apiKeyExpression,
    });
    if (Object.keys(changes).length === 0) {
      onDismiss();
      return;
    }
    updateApi.mutate(changes, {
      onSuccess: (updated) => {
        flash.reportSuccess(`Successfully updated API ${updated.name}.`);
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Edit API details"
      saving={updateApi.isPending}
      error={dialogFailure(updateApi.error, `Failed to update API ${api.name}`)}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="API name" errorText={showErrors ? errors.name : undefined}>
          <Input value={name} onChange={({ detail }) => setName(detail.value)} />
        </FormField>
        <FormField
          label={
            <span>
              Description <i>- optional</i>
            </span>
          }
        >
          <Input
            value={description}
            ariaLabel="Description"
            onChange={({ detail }) => setDescription(detail.value)}
          />
        </FormField>
        <FormField
          label="Route selection expression"
          description="A change applies to deployed stages after their next deployment."
          errorText={showErrors ? errors.routeSelectionExpression : undefined}
        >
          <Input value={expression} onChange={({ detail }) => setExpression(detail.value)} />
        </FormField>
        <FormField
          label="API key selection expression"
          description="Where API Gateway reads the API key of a client when $connect requires one. A change applies to deployed stages after their next deployment."
        >
          <Select
            selectedOption={
              API_KEY_SELECTION_EXPRESSIONS.find((option) => option.value === apiKeyExpression) ??
              null
            }
            options={API_KEY_SELECTION_EXPRESSIONS}
            ariaLabel="API key selection expression"
            onChange={({ detail }) =>
              setApiKeyExpression(detail.selectedOption.value ?? apiKeyExpression)
            }
          />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
