import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeployHttpStage, useHttpStages } from '../apigateway-queries';

/** The select shows the failure too, with a retry, when its list is opened. */
function selectStatus(stages: {
  isPending: boolean;
  isError: boolean;
}): NonNullable<SelectProps['statusType']> {
  if (stages.isError) return 'error';
  return stages.isPending ? 'loading' : 'finished';
}

interface DeployHttpApiModalProps {
  apiId: string;
  /** The stage the page shows, chosen first when it can be deployed by hand. */
  preferredStageName: string | null;
  onDismiss: () => void;
}

/**
 * Built without a capture. Auto-deploy stages are listed but cannot be chosen: they get every
 * change on their own, as on the console.
 */
export function DeployHttpApiModal({
  apiId,
  preferredStageName,
  onDismiss,
}: DeployHttpApiModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const stages = useHttpStages(apiId);
  const deployStage = useDeployHttpStage(apiId);
  const [chosenStageName, setChosenStageName] = useState<string | null>(null);
  const [description, setDescription] = useState('');

  const manualStages = (stages.data ?? []).filter((stage) => !stage.autoDeploy);
  const stageName =
    chosenStageName ??
    manualStages.find((stage) => stage.name === preferredStageName)?.name ??
    manualStages[0]?.name ??
    null;
  const hasNoManualStage = stages.isSuccess && manualStages.length === 0;

  function deploy(): void {
    if (!stageName) return;
    deployStage.mutate(
      { stageName, description: description.trim() || undefined },
      {
        onSuccess: ({ deploymentId }) => {
          notify({
            type: 'success',
            content: `Successfully deployed to stage ${stageName} (deployment ${deploymentId}).`,
          });
          onDismiss();
        },
        onError: (error) => reportError(error, `Failed to deploy to stage ${stageName}`),
      },
    );
  }

  return (
    <Modal
      visible
      header="Deploy API"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!stageName}
              loading={deployStage.isPending}
              onClick={deploy}
            >
              Deploy
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box variant="p">
          Choose the stage to deploy the latest changes of this API to. Stages with automatic
          deployment get every change on their own.
        </Box>
        {hasNoManualStage && (
          <Alert type="info">
            Every stage of this API deploys changes automatically. Create a stage without
            auto-deploy to deploy by hand.
          </Alert>
        )}
        {stages.error && (
          <ResourceErrorAlert
            error={stages.error}
            resourceLabel="stages"
            onRetry={() => void stages.refetch()}
          />
        )}
        <FormField label="Stage">
          <Select
            selectedOption={stageName ? { value: stageName, label: stageName } : null}
            options={(stages.data ?? []).map((stage) => ({
              value: stage.name,
              label: stage.name,
              disabled: stage.autoDeploy,
              description: stage.autoDeploy ? 'Auto-deploy is on' : undefined,
            }))}
            placeholder="Choose a stage"
            statusType={selectStatus(stages)}
            loadingText="Loading stages"
            errorText="The stages could not be loaded."
            recoveryText="Retry"
            onLoadItems={() => void stages.refetch()}
            ariaLabel="Stage"
            onChange={({ detail }) => setChosenStageName(detail.selectedOption.value ?? null)}
          />
        </FormField>
        <FormField
          label={
            <>
              Deployment description - <i>optional</i>
            </>
          }
        >
          <Textarea
            value={description}
            ariaLabel="Deployment description"
            onChange={({ detail }) => setDescription(detail.value)}
          />
        </FormField>
      </SpaceBetween>
    </Modal>
  );
}
