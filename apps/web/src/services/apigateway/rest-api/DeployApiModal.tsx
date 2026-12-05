import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { apigatewayApi } from '../apigateway-api';
import { validateRestStageName } from '../apigateway-format';
import { useDeployRestApi, useRestStages } from '../apigateway-queries';

/** The console marks the "create a stage" choice with asterisks. */
const NEW_STAGE_VALUE = '*New stage*';
const NEW_STAGE_OPTION: SelectProps.Option = { value: NEW_STAGE_VALUE, label: NEW_STAGE_VALUE };

interface DeployApiModalProps {
  apiId: string;
  onDismiss: () => void;
}

/** Built without a capture, from the console's Deploy API dialog. Mount it only while open. */
export function DeployApiModal({ apiId, onDismiss }: DeployApiModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const stages = useRestStages(apiId);
  const deploy = useDeployRestApi(apiId);
  const [selectedStage, setSelectedStage] = useState<SelectProps.Option>(NEW_STAGE_OPTION);
  const [stageName, setStageName] = useState('');
  const [description, setDescription] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const isNewStage = selectedStage.value === NEW_STAGE_VALUE;
  const targetStageName = isNewStage ? stageName.trim() : (selectedStage.value ?? '');
  const stageNameError = isNewStage && hasSubmitted ? validateRestStageName(stageName) : undefined;
  const stageOptions: SelectProps.Option[] = [
    NEW_STAGE_OPTION,
    ...(stages.data ?? []).map((stage) => ({ value: stage.name, label: stage.name })),
  ];

  async function notifyDeployed(deployedStageName: string): Promise<void> {
    let invokeUrl: string | undefined;
    try {
      const deployedStages = await apigatewayApi.listRestStages(apiId);
      invokeUrl = deployedStages.find((stage) => stage.name === deployedStageName)?.invokeUrl;
    } catch {
      // The deployment worked; only the URL in the message is missing
    }
    notify({
      type: 'success',
      header: `Successfully deployed to stage ${deployedStageName}.`,
      content: invokeUrl ? (
        <>
          Invoke URL: <CopyableValue label="Invoke URL" value={invokeUrl} />
        </>
      ) : undefined,
    });
  }

  function submit(event?: FormEvent): void {
    event?.preventDefault();
    setHasSubmitted(true);
    if (isNewStage && validateRestStageName(stageName)) return;
    const trimmedDescription = description.trim();
    deploy.mutate(
      {
        stageName: targetStageName,
        ...(trimmedDescription ? { description: trimmedDescription } : {}),
      },
      {
        onSuccess: async () => {
          onDismiss();
          await notifyDeployed(targetStageName);
        },
        onError: (error) => reportError(error, 'Failed to deploy API'),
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
            <Button variant="primary" loading={deploy.isPending} onClick={() => submit()}>
              Deploy
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={submit} noValidate>
        <SpaceBetween size="m">
          <Box variant="p">
            Create or select a stage where your API will be deployed. You can use the deployment
            history to revert or change the active deployment for a stage.
          </Box>
          <FormField label="Stage">
            <Select
              selectedOption={selectedStage}
              options={stageOptions}
              statusType={stages.isPending ? 'loading' : 'finished'}
              loadingText="Loading stages"
              ariaLabel="Stage"
              onChange={({ detail }) => setSelectedStage(detail.selectedOption)}
            />
          </FormField>
          {isNewStage && (
            <FormField label="Stage name" errorText={stageNameError}>
              <Input
                value={stageName}
                placeholder="Enter a new stage name"
                ariaLabel="Stage name"
                onChange={({ detail }) => setStageName(detail.value)}
              />
            </FormField>
          )}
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
      </form>
    </Modal>
  );
}
