import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';

import { JsonBlock } from '../../components/JsonBlock';
import { LoadingState } from '../../components/LoadingState';
import { ResourceErrorAlert } from '../../components/ResourceErrorAlert';
import type { RegistryInfo } from './ecr-types';
import { useRegistry } from './ecr-queries';
import { buildPushCommands, type PushCommandsPlatform } from './push-commands';

interface PushCommandsModalProps {
  repositoryName: string;
  onDismiss: () => void;
}

function CommandSteps({
  registry,
  repositoryName,
  platform,
}: {
  registry: RegistryInfo;
  repositoryName: string;
  platform: PushCommandsPlatform;
}) {
  const steps = buildPushCommands({
    registry,
    repositoryName,
    apiOrigin: window.location.origin,
    platform,
  });
  return (
    <ol>
      {steps.map((step, index) => (
        <li key={step.id}>
          <SpaceBetween size="xs">
            <Box>{step.description}</Box>
            <JsonBlock text={step.command} label={`Step ${index + 1} command`} showCopyButton />
          </SpaceBetween>
        </li>
      ))}
    </ol>
  );
}

/**
 * The console's "View push commands", built without a capture. The emulator's registry refuses
 * docker push, so the steps save the image and import it through Playground instead.
 */
export function PushCommandsModal({ repositoryName, onDismiss }: PushCommandsModalProps) {
  const registry = useRegistry();

  return (
    <Modal
      visible
      size="large"
      header={`Push commands for ${repositoryName}`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <Button variant="primary" onClick={onDismiss}>
            Close
          </Button>
        </Box>
      }
    >
      {registry.error ? (
        <ResourceErrorAlert
          error={registry.error}
          resourceLabel="registry"
          onRetry={() => void registry.refetch()}
        />
      ) : !registry.data ? (
        <LoadingState text="Loading push commands" />
      ) : (
        <SpaceBetween size="m">
          <Box>
            Make sure that you have the latest version of the AWS CLI and Docker installed. Use the
            following steps to authenticate and push an image to your repository.
          </Box>
          <Alert type="info">
            The emulator&apos;s registry serves docker login and docker pull, but it refuses docker
            push. Step 3 pushes the saved image through the ECR API with Playground.
          </Alert>
          <Tabs
            tabs={[
              {
                id: 'unix',
                label: 'macOS / Linux',
                content: (
                  <CommandSteps
                    registry={registry.data}
                    repositoryName={repositoryName}
                    platform="unix"
                  />
                ),
              },
              {
                id: 'windows',
                label: 'Windows',
                content: (
                  <CommandSteps
                    registry={registry.data}
                    repositoryName={repositoryName}
                    platform="windows"
                  />
                ),
              },
            ]}
          />
        </SpaceBetween>
      )}
    </Modal>
  );
}
