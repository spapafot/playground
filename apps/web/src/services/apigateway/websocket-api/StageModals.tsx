import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { type ReactNode, useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { validateRestStageName } from '../apigateway-format';
import { useCreateWebSocketStage, useDeployWebSocketApi } from './websocket-queries';

interface ModalFrameProps {
  header: string;
  submitText: string;
  isPending: boolean;
  onSubmit: () => void;
  onDismiss: () => void;
  children: ReactNode;
}

function ModalFrame({
  header,
  submitText,
  isPending,
  onSubmit,
  onDismiss,
  children,
}: ModalFrameProps) {
  return (
    <Modal
      visible
      header={header}
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={isPending} onClick={onSubmit}>
              {submitText}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">{children}</SpaceBetween>
    </Modal>
  );
}

interface CreateStageModalProps {
  apiId: string;
  takenNames: readonly string[];
  onDismiss: () => void;
}

/** Built without a capture, from the HTTP API's Create stage page. */
export function CreateStageModal({ apiId, takenNames, onDismiss }: CreateStageModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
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
          notify({ type: 'success', content: `Successfully created stage ${stageName}.` });
          onDismiss();
        },
        onError: (error) => reportError(error, `Failed to create stage ${stageName}`),
      },
    );
  }

  return (
    <ModalFrame
      header="Create stage"
      submitText="Create stage"
      isPending={createStage.isPending}
      onSubmit={submit}
      onDismiss={onDismiss}
    >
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
    </ModalFrame>
  );
}

interface DeployStageModalProps {
  apiId: string;
  stageName: string;
  onDismiss: () => void;
}

/** Built without a capture: deploys the API's current routes to a stage without auto-deploy. */
export function DeployStageModal({ apiId, stageName, onDismiss }: DeployStageModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deploy = useDeployWebSocketApi(apiId);
  const [description, setDescription] = useState('');

  function submit(): void {
    deploy.mutate(
      { stageName, description: description.trim() },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully deployed to stage ${stageName}.` });
          onDismiss();
        },
        onError: (error) => reportError(error, `Failed to deploy to stage ${stageName}`),
      },
    );
  }

  return (
    <ModalFrame
      header={`Deploy to stage ${stageName}`}
      submitText="Deploy"
      isPending={deploy.isPending}
      onSubmit={submit}
      onDismiss={onDismiss}
    >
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
    </ModalFrame>
  );
}
