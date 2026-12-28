import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DEFAULT_REGION } from '../../../config';
import { useNotifications } from '../../../shell/notifications';
import { secretsManagerApi } from '../secretsmanager-api';
import { formatUtcDate, formatUtcDateTime } from '../secretsmanager-format';
import { secretsManagerPaths } from '../secretsmanager-paths';
import { useSecretsManagerMutation } from '../secretsmanager-queries';
import type { SecretDetail } from '../secretsmanager-types';
import { SecretModal } from './SecretModal';
import './schedule-deletion.css';

// DeleteSecret's recovery window
const MIN_WAITING_DAYS = 7;
const MAX_WAITING_DAYS = 30;
const WHOLE_NUMBER = /^\d+$/;
const WAITING_PERIOD_HINT = `Must be from ${MIN_WAITING_DAYS} to ${MAX_WAITING_DAYS} days.`;

function isValidWaitingPeriod(days: string): boolean {
  if (!WHOLE_NUMBER.test(days)) return false;
  const value = Number(days);
  return value >= MIN_WAITING_DAYS && value <= MAX_WAITING_DAYS;
}

interface ScheduleDeletionModalProps {
  secret: SecretDetail;
  onDismiss: () => void;
  /** True while the request runs; the page stops reading what a marked secret refuses. */
  onSchedulingChange: (isScheduling: boolean) => void;
}

export function ScheduleDeletionModal({
  secret,
  onDismiss,
  onSchedulingChange,
}: ScheduleDeletionModalProps) {
  const { name: secretName, lastAccessedDate } = secret;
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
      header="Disable secret and schedule deletion"
      primaryLabel="Schedule deletion"
      loading={schedule.isPending}
      error={schedule.error}
      onPrimary={scheduleDeletion}
      onDismiss={onDismiss}
    >
      <Box variant="p">
        You are attempting to delete the primary secret <b>{secretName}</b> in{' '}
        <b>{DEFAULT_REGION}</b>.{' '}
        {lastAccessedDate
          ? `This secret was last accessed on ${formatUtcDate(lastAccessedDate)}.`
          : 'This secret has never been accessed.'}{' '}
        Secrets Manager requires a minimum waiting period of {MIN_WAITING_DAYS} days before deleting
        a secret. You will not be able to retrieve the secret once it is scheduled for deletion.
      </Box>
      <FormField
        label="Waiting period"
        constraintText={WAITING_PERIOD_HINT}
        errorText={hasSubmitted && !isValid ? WAITING_PERIOD_HINT : undefined}
      >
        <SpaceBetween direction="horizontal" size="xs" alignItems="center">
          <div className="waiting-period-input">
            <Input
              type="number"
              inputMode="numeric"
              value={days}
              onChange={({ detail }) => setDays(detail.value)}
            />
          </div>
          <span>days</span>
        </SpaceBetween>
      </FormField>
    </SecretModal>
  );
}
