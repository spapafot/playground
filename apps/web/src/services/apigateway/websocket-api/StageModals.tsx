import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { validateRestStageName } from '../apigateway-format';
import { useFormFlash } from '../../../shell/use-form-flash';
import { useCreateWebSocketStage, useDeployWebSocketApi } from './websocket-queries';

interface CreateStageModalProps {
  apiId: string;
  takenNames: readonly string[];
  onDismiss: () => void;
}

/** Built without a capture, from the HTTP API's Create stage page. */
export function CreateStageModal({ apiId, takenNames, onDismiss }: CreateStageModalProps) {
  const flash = useFormFlash('apigateway-websocket-api-create-stage-modal');
  const createStage = useCreateWebSocketStage(apiId);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [autoDeploy, setAutoDeploy] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  function validateName(): string | undefined {
    if (takenNames.includes(name.trim())) return `The API already has a stage ${name.trim()}.`;
    return validateRestStageName(name);
  }

  function submit(): void {
    setShowErrors(true);
    if (validateName()) return;
    const stageName = name.trim();
    createStage.mutate(
      { name: stageName, description: description.trim(), autoDeploy },
      {
        onSuccess: () => {
          flash.reportSuccess(`Successfully created stage ${stageName}.`);
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Create stage"
      saveLabel="Create stage"
      saving={createStage.isPending}
      error={dialogFailure(createStage.error, `Failed to create stage ${name.trim()}`)}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Stage name" errorText={showErrors ? validateName() : undefined}>
          <Input value={name} onChange={({ detail }) => setName(detail.value)} />
        </FormField>
        <FormField
          label={
            <span>
              Stage description <i>- optional</i>
            </span>
          }
        >
          <Input
            value={description}
            ariaLabel="Stage description"
            onChange={({ detail }) => setDescription(detail.value)}
          />
        </FormField>
        <Toggle
          checked={autoDeploy}
          description="Deploys every change to the stage at once. Without it, the stage answers only after its first deployment."
          onChange={({ detail }) => setAutoDeploy(detail.checked)}
        >
          Auto-deploy
        </Toggle>
      </SpaceBetween>
    </FormModal>
  );
}

interface DeployStageModalProps {
  apiId: string;
  stageName: string;
  onDismiss: () => void;
}

/** Built without a capture: deploys the API's current routes to a stage without auto-deploy. */
export function DeployStageModal({ apiId, stageName, onDismiss }: DeployStageModalProps) {
  const flash = useFormFlash('apigateway-websocket-api-deploy-stage-modal');
  const deploy = useDeployWebSocketApi(apiId);
  const [description, setDescription] = useState('');

  function submit(): void {
    deploy.mutate(
      { stageName, description: description.trim() },
      {
        onSuccess: () => {
          flash.reportSuccess(`Successfully deployed to stage ${stageName}.`);
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header={`Deploy to stage ${stageName}`}
      saveLabel="Deploy"
      saving={deploy.isPending}
      error={dialogFailure(deploy.error, `Failed to deploy to stage ${stageName}`)}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <Box variant="p">Every route needs an integration before the API can be deployed.</Box>
        <FormField
          label={
            <span>
              Deployment description <i>- optional</i>
            </span>
          }
        >
          <Input
            value={description}
            ariaLabel="Deployment description"
            onChange={({ detail }) => setDescription(detail.value)}
          />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
