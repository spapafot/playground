import FormField from '@cloudscape-design/components/form-field';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useUpdateHttpStage } from '../apigateway-queries';
import type { HttpStage } from '../apigateway-types';
import { useFormFlash } from '../../../shell/use-form-flash';

interface EditStageModalProps {
  apiId: string;
  stage: HttpStage;
  onDismiss: () => void;
}

/** Built without a capture. Throttling and detailed metrics have their own pages. */
export function EditStageModal({ apiId, stage, onDismiss }: EditStageModalProps) {
  const flash = useFormFlash('apigateway-http-api-edit-stage-modal');
  const updateStage = useUpdateHttpStage(apiId);
  // The stage can be read again while the dialog is open
  const [opened] = useState(stage.autoDeploy);
  const [autoDeploy, setAutoDeploy] = useState(opened);

  function save(): void {
    if (autoDeploy === opened) {
      onDismiss();
      return;
    }
    updateStage.mutate(
      { stageName: stage.name, autoDeploy },
      {
        onSuccess: () => {
          flash.reportSuccess(`Successfully updated stage ${stage.name}.`);
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header={`Edit stage ${stage.name}`}
      saveLabel="Save"
      saving={updateStage.isPending}
      error={dialogFailure(updateStage.error, `Failed to update stage ${stage.name}`)}
      onSave={save}
      onDismiss={onDismiss}
    >
      <FormField
        label="Auto-deploy"
        description="Automatically deploy changes to the API to this stage."
      >
        <Toggle checked={autoDeploy} onChange={({ detail }) => setAutoDeploy(detail.checked)}>
          Enable automatic deployment
        </Toggle>
      </FormField>
    </FormModal>
  );
}
