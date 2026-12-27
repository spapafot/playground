import { Alert, Button, Flex, Text } from '@aws-amplify/ui-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { amplifyPaths } from '../amplify-paths';
import { errorMessage } from '../create/create-validation';
import { DeploymentSourceFields } from '../deployments/DeploymentSourceFields';
import { isUnfinishedDeploymentError } from '../deployments/deployment-format';
import {
  EMPTY_SOURCE_FORM,
  hasSource,
  sourceFromForm,
  sourceProblem,
  type DeploymentSourceFormValue,
} from '../deployments/deployment-source-form';
import { useDeploy, useStopUnfinishedJobs } from '../deployments/deployments-queries';
import { AmplifyDialog } from '../ui';

export interface DeployUpdatesDialogProps {
  appId: string;
  branchName: string;
  open: boolean;
  onClose: () => void;
}

/** "Deploy updates" on a branch card (built without a capture): a new manual deployment. */
export function DeployUpdatesDialog(props: DeployUpdatesDialogProps) {
  return props.open ? <OpenDeployUpdatesDialog {...props} /> : null;
}

function OpenDeployUpdatesDialog({ appId, branchName, onClose }: DeployUpdatesDialogProps) {
  const navigate = useNavigate();
  const deploy = useDeploy(appId, branchName);
  const stopUnfinished = useStopUnfinishedJobs(appId, branchName);
  const [source, setSource] = useState<DeploymentSourceFormValue>(EMPTY_SOURCE_FORM);
  const [isSubmitted, setIsSubmitted] = useState(false);

  function submit(): void {
    setIsSubmitted(true);
    const deployment = sourceFromForm(source);
    if (!deployment) {
      return;
    }
    stopUnfinished.reset();
    deploy.mutate(deployment, {
      onSuccess: () => {
        onClose();
        navigate(amplifyPaths.deployments(appId, branchName));
      },
    });
  }

  const isBlocked = deploy.isError && isUnfinishedDeploymentError(deploy.error);
  return (
    <AmplifyDialog
      open
      onClose={onClose}
      heading="Deploy updates"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <DoubleClickGuard>
            <Button
              variation="primary"
              isDisabled={!hasSource(source)}
              isLoading={deploy.isPending}
              loadingText="Save and deploy"
              onClick={submit}
            >
              Save and deploy
            </Button>
          </DoubleClickGuard>
        </>
      }
    >
      <Flex direction="column" gap="medium">
        <Text>Deploy a new build output to {branchName}.</Text>
        <DeploymentSourceFields
          value={source}
          onChange={setSource}
          error={isSubmitted ? sourceProblem(source) : null}
        />
        {deploy.isError && !stopUnfinished.isSuccess && (
          <Alert
            variation="error"
            heading={isBlocked ? 'A deployment is still unfinished' : undefined}
          >
            <Flex direction="column" gap="small" alignItems="flex-start">
              <span>{errorMessage(deploy.error)}</span>
              {isBlocked && (
                <DoubleClickGuard>
                  <Button
                    size="small"
                    isLoading={stopUnfinished.isPending}
                    loadingText="Stopping"
                    onClick={() => stopUnfinished.mutate()}
                  >
                    Stop unfinished deployments
                  </Button>
                </DoubleClickGuard>
              )}
            </Flex>
          </Alert>
        )}
        {stopUnfinished.isError && (
          <Alert variation="error">{errorMessage(stopUnfinished.error)}</Alert>
        )}
        {stopUnfinished.isSuccess && (
          <Alert variation="info">
            {stopUnfinished.data.length > 0
              ? `Stopped ${stopUnfinished.data.map((jobId) => `deployment ${jobId}`).join(', ')}. Choose Save and deploy to try again.`
              : 'No unfinished deployment is left. Choose Save and deploy to try again.'}
          </Alert>
        )}
      </Flex>
    </AmplifyDialog>
  );
}
