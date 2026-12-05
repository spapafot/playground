import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useNotifications } from '../../../shell/notifications';
import { secretsManagerApi } from '../secretsmanager-api';
import { formatUtcDateTime } from '../secretsmanager-format';
import { secretsManagerPaths } from '../secretsmanager-paths';
import { useSecretsManagerMutation } from '../secretsmanager-queries';
import { SecretModal } from './SecretModal';

// DeleteSecret's recovery window
const MIN_WAITING_DAYS = 7;
const MAX_WAITING_DAYS = 30;
const WHOLE_NUMBER = /^\d+$/;
const WAITING_PERIOD_HINT = `Enter a number from ${MIN_WAITING_DAYS} to ${MAX_WAITING_DAYS}.`;

function isValidWaitingPeriod(days: string): boolean {
  if (!WHOLE_NUMBER.test(days)) return false;
  const value = Number(days);
  return value >= MIN_WAITING_DAYS && value <= MAX_WAITING_DAYS;
}

interface ScheduleDeletionModalProps {
  secretName: string;
  onDismiss: () => void;
  /** True while the request runs; the page stops reading what a marked secret refuses. */
  onSchedulingChange: (isScheduling: boolean) => void;
}

export function ScheduleDeletionModal({
  secretName,
  onDismiss,
  onSchedulingChange,
}: ScheduleDeletionModalProps) {
  const { notify } = useNotifications();
  const navigate = useNavigate();
  const [days, setDays] = useState(String(MAX_WAITING_DAYS));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const schedule = useSecretsManagerMutation(
    (recoveryWindowInDays: number) =>
      secretsManagerApi.scheduleDeletion(secretName, recoveryWindowInDays),
    () => [secretName],
  );
  const isValid = isValidWaitingPeriod(days);

  function scheduleDeletion(): void {
    setHasSubmitted(true);
    if (!isValid) return;
    onSchedulingChange(true);
    schedule.mutate(Number(days), {
      onSuccess: (deletionDate) => {
        notify({
          type: 'success',
          content: `Secret ${secretName} is scheduled for deletion on ${formatUtcDateTime(deletionDate)}.`,
        });
        navigate(secretsManagerPaths.secrets);
      },
      onError: () => onSchedulingChange(false),
    });
  }

  return (
    <SecretModal
      header="Schedule secret deletion"
      primaryLabel="Schedule deletion"
      loading={schedule.isPending}
      error={schedule.error}
      onPrimary={scheduleDeletion}
      onDismiss={onDismiss}
    >
      <Box variant="p">
        While the secret waits for deletion, it can&apos;t be retrieved or changed. You can cancel
        the deletion until the waiting period ends.
      </Box>
      <FormField
        label="Waiting period (in days)"
        constraintText={WAITING_PERIOD_HINT}
        errorText={hasSubmitted && !isValid ? WAITING_PERIOD_HINT : undefined}
      >
        <Input
          type="number"
          inputMode="numeric"
          value={days}
          onChange={({ detail }) => setDays(detail.value)}
        />
      </FormField>
    </SecretModal>
  );
}
