import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';

import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications } from '../../../shell/notifications';
import { lambdaPaths } from '../../lambda/lambda-paths';
import { secretsManagerApi } from '../secretsmanager-api';
import {
  formatOwningService,
  formatRotationSchedule,
  formatUtcDateTime,
  formatWindowDuration,
  lambdaFunctionName,
} from '../secretsmanager-format';
import { useSecretsManagerMutation } from '../secretsmanager-queries';
import type { SecretDetail } from '../secretsmanager-types';
import { EditRotationModal } from './EditRotationModal';
import { ownedActionReason, type SecretRestrictions } from './secret-restrictions';
import { SecretModal } from './SecretModal';

const NO_FUNCTION_REASON = 'No Lambda rotation function is set. Edit rotation to choose one.';
// RotateSecret turns rotation back on, so rotating now would undo the user's choice silently
const ROTATION_OFF_REASON = 'Automatic rotation is off. Turn it on in Edit rotation first.';

function RotateImmediatelyModal({
  secretName,
  owningService,
  onDismiss,
}: {
  secretName: string;
  owningService: string | null;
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
        notify({ type: 'success', content: `Rotation of secret ${secretName} started.` });
        onDismiss();
      },
    });
  }

  return (
    <SecretModal
      header="Rotate secret immediately"
      primaryLabel="Rotate"
      loading={rotate.isPending}
      error={rotate.error}
      onPrimary={confirmRotate}
      onDismiss={onDismiss}
    >
      <Box variant="p">
        {owningService
          ? `${formatOwningService(owningService)} rotates the secret now.`
          : 'Secrets Manager invokes the rotation function now.'}
      </Box>
    </SecretModal>
  );
}

function rotateImmediatelyReason(secret: SecretDetail): string | undefined {
  if (secret.owningService) return undefined;
  if (!secret.rotation.lambdaArn) return NO_FUNCTION_REASON;
  return secret.rotation.enabled ? undefined : ROTATION_OFF_REASON;
}

interface RotationTabProps {
  secret: SecretDetail;
  restrictions: SecretRestrictions;
  onRefresh: () => void;
}

export function RotationTab({ secret, restrictions, onRefresh }: RotationTabProps) {
  const [openModal, setOpenModal] = useState<'edit' | 'rotate' | null>(null);
  const { rotation } = secret;
  const editReason = ownedActionReason(restrictions);
  // A managed secret rotates through its owning service, without a function of its own
  const rotateReason = restrictions.deletionReason ?? rotateImmediatelyReason(secret);
  const functionName = rotation.lambdaArn ? lambdaFunctionName(rotation.lambdaArn) : null;

  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh rotation configuration"
                onClick={onRefresh}
              />
              <Button
                disabled={rotateReason !== undefined}
                disabledReason={rotateReason}
                onClick={() => setOpenModal('rotate')}
              >
                Rotate secret immediately
              </Button>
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
        columns={3}
        items={[
          {
            label: 'Rotation status',
            value: rotation.enabled ? (
              <StatusIndicator type="success">Enabled</StatusIndicator>
            ) : (
              'Disabled'
            ),
          },
          { label: 'Rotation schedule', value: formatRotationSchedule(rotation) },
          { label: 'Window duration', value: formatWindowDuration(rotation.duration) },
          { label: 'Last rotated date (UTC)', value: formatUtcDateTime(rotation.lastRotatedDate) },
          {
            label: 'Next rotation date (UTC)',
            value: formatUtcDateTime(rotation.nextRotationDate),
          },
          {
            label: 'Lambda rotation function',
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
          owningService={secret.owningService}
          onDismiss={() => setOpenModal(null)}
        />
      )}
    </Container>
  );
}
