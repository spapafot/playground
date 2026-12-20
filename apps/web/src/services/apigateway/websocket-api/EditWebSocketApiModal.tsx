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
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateApi = useUpdateWebSocketApi(api.id);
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
    updateApi.mutate(
      {
        name: name.trim(),
        description: description.trim(),
        routeSelectionExpression: expression.trim(),
        apiKeySelectionExpression: apiKeyExpression,
      },
      {
        onSuccess: (updated) => {
          notify({ type: 'success', content: `Successfully updated API ${updated.name}.` });
          onDismiss();
        },
        onError: (error) => reportError(error, `Failed to update API ${api.name}`),
      },
    );
  }

  return (
    <Modal
      visible
      header="Edit API details"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={updateApi.isPending} onClick={submit}>
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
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
    </Modal>
  );
}
