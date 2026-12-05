import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { useUpdateHttpStage } from '../apigateway-queries';
import type { HttpStage } from '../apigateway-types';

interface EditStageModalProps {
  apiId: string;
  stage: HttpStage;
  onDismiss: () => void;
}

/** Built without a capture. Throttling and detailed metrics have their own pages. */
export function EditStageModal({ apiId, stage, onDismiss }: EditStageModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateStage = useUpdateHttpStage(apiId);
  const [autoDeploy, setAutoDeploy] = useState(stage.autoDeploy);

  function save(): void {
    updateStage.mutate(
      { stageName: stage.name, autoDeploy },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully updated stage ${stage.name}.` });
          onDismiss();
        },
        onError: (error) => reportError(error, `Failed to update stage ${stage.name}`),
      },
    );
  }

  return (
    <Modal
      visible
      header={`Edit stage ${stage.name}`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={updateStage.isPending} onClick={save}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <FormField
        label="Auto-deploy"
        description="Automatically deploy changes to the API to this stage."
      >
        <Toggle checked={autoDeploy} onChange={({ detail }) => setAutoDeploy(detail.checked)}>
          Enable automatic deployment
        </Toggle>
      </FormField>
    </Modal>
  );
}
