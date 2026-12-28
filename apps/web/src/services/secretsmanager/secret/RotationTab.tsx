import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications } from '../../../shell/notifications';
import { lambdaPaths } from '../../lambda/lambda-paths';
import { secretsManagerApi } from '../secretsmanager-api';
import {
  formatNextRotation,
  formatRotationSchedule,
  formatUtcDateTime,
  formatWindowDuration,
  lambdaFunctionName,
} from '../secretsmanager-format';
import { useSecretsManagerMutation } from '../secretsmanager-queries';
import type { SecretDetail, SecretRotation } from '../secretsmanager-types';
import { EditRotationModal } from './EditRotationModal';
import { managedReason } from './secret-restrictions';
import { SecretModal } from './SecretModal';

/** A label with the text that the console has under it. */
function DescribedLabel({ label, description }: { label: string; description: string }) {
  return (
    // One element: the label and its description would stand in one row
    <div>
      {label}
      <Box variant="small" color="text-body-secondary" display="block">
        {description}
      </Box>
    </div>
  );
}

function RotateImmediatelyModal({
  secretName,
  rotation,
  onDismiss,
}: {
  secretName: string;
  rotation: SecretRotation;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const rotate = useSecretsManagerMutation(
    () => secretsManagerApi.rotateImmediately(secretName),
    () => [secretName],
  );

  function confirmRotate(): void {
    rotate.mutate(undefined, {
      onSuccess: () => {
        notify({ type: 'success', content: `Rotating your secret ${secretName}` });
        onDismiss();
      },
    });
  }

  return (
    <SecretModal
      hasButtonsAtStart
      header="Rotate secret"
      primaryLabel="Rotate"
      loading={rotate.isPending}
      error={rotate.error}
      onPrimary={confirmRotate}
      onDismiss={onDismiss}
    >
      <Box variant="p">
        This secret will be rotated immediately and the rotation schedule will be reset based on the
        following information:
      </Box>
      <DescribedLabel label="Rotation Schedule" description={formatRotationSchedule(rotation)} />
      <DescribedLabel
        label="Next rotation dates"
        description={formatNextRotation(rotation.nextRotationDate)}
      />
    </SecretModal>
  );
}

export function RotationTab({ secret }: { secret: SecretDetail }) {
  const [openModal, setOpenModal] = useState<'edit' | 'rotate' | null>(null);
  const { rotation } = secret;
  const editReason = managedReason(secret);
  const functionName = rotation.lambdaArn ? lambdaFunctionName(rotation.lambdaArn) : null;

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Rotation configuration" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              {/* RotateSecret turns rotation back on, so rotating would undo that it is off */}
              {rotation.enabled && (
                <Button onClick={() => setOpenModal('rotate')}>Rotate secret immediately</Button>
              )}
              <Button
                disabled={editReason !== undefined}
                disabledReason={editReason}
                onClick={() => setOpenModal('edit')}
              >
                Edit rotation
              </Button>
            </SpaceBetween>
          }
        >
          Rotation configuration
        </Header>
      }
    >
      <KeyValuePairs
        items={[
          {
            label: 'Rotation status',
            value: rotation.enabled ? (
              <StatusIndicator type="success">Enabled</StatusIndicator>
            ) : (
              <StatusIndicator type="stopped">Disabled</StatusIndicator>
            ),
          },
          { label: 'Rotation schedule', value: formatRotationSchedule(rotation) },
          ...(rotation.duration
            ? [{ label: 'Window duration', value: formatWindowDuration(rotation.duration) }]
            : []),
          { label: 'Last rotated date (UTC)', value: formatUtcDateTime(rotation.lastRotatedDate) },
          {
            label: (
              <DescribedLabel
                label="Next rotation date (UTC)"
                description="The next rotation is scheduled to occur on or before this date."
              />
            ),
            value: formatNextRotation(rotation.nextRotationDate),
          },
          {
            label: (
              <DescribedLabel
                label="Lambda rotation function"
                description="The Lambda function that has permissions to rotate this secret."
              />
            ),
            value: functionName ? (
              <RouterLink href={lambdaPaths.function(functionName)}>{functionName}</RouterLink>
            ) : (
              EMPTY_VALUE
            ),
          },
        ]}
      />
      {openModal === 'edit' && (
        <EditRotationModal
          secretName={secret.name}
          secretArn={secret.arn}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal === 'rotate' && (
        <RotateImmediatelyModal
          secretName={secret.name}
          rotation={rotation}
          onDismiss={() => setOpenModal(null)}
        />
      )}
    </Container>
  );
}
