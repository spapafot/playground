import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { useSetRequestModel, useWebSocketModels } from './websocket-queries';
import type { WebSocketRoute } from './websocket-types';

const NO_MODEL = { value: '', label: 'None', description: 'Messages are not checked.' };

/** Built without a capture: the model a route checks each message against. Mount it while open. */
export function RequestModelModal({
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
  const setRequestModel = useSetRequestModel(apiId);
  const [modelName, setModelName] = useState(route.requestModel ?? '');
  const options = [
    NO_MODEL,
    ...(models.data ?? []).map((model) => ({
      value: model.name,
      label: model.name,
      description: model.description ?? undefined,
    })),
  ];
  let statusType: 'loading' | 'error' | 'finished' = 'finished';
  if (models.isPending) statusType = 'loading';
  else if (models.isError) statusType = 'error';

  function save(): void {
    setRequestModel.mutate(
      { routeId: route.id, modelName: modelName || null },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully updated the request model of route ${route.routeKey}.`,
          });
          onDismiss();
        },
        onError: (error) =>
          reportError(error, `Failed to update the request model of route ${route.routeKey}`),
      },
    );
  }

  return (
    <Modal
      visible
      header={`Edit request model of ${route.routeKey}`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={setRequestModel.isPending} onClick={save}>
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <FormField
        label="Request model"
        description="API Gateway answers a message that does not match the model with Invalid request body, without calling the integration. Stages without auto-deploy use it after their next deployment."
      >
        <Select
          selectedOption={options.find((option) => option.value === modelName) ?? null}
          options={options}
          ariaLabel="Request model"
          statusType={statusType}
          loadingText="Loading models"
          errorText="The models could not be loaded."
          onChange={({ detail }) => setModelName(detail.selectedOption.value ?? '')}
        />
      </FormField>
    </Modal>
  );
}
