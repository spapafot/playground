import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { formatDateTime } from '../../../utils/format';
import { getObjectName } from '../s3-format';
import type { ObjectRef } from '../s3-types';
import { objectActionsApi, type PresignedUrl } from './object-actions-api';

type TimeUnit = 'minutes' | 'hours';

const SECONDS_PER_UNIT: Record<TimeUnit, number> = { minutes: 60, hours: 3600 };
/** The console signs links for at most 12 hours. */
const MAX_PER_UNIT: Record<TimeUnit, number> = { minutes: 720, hours: 12 };
const UNIT_LABELS: Record<TimeUnit, string> = { minutes: 'Minutes', hours: 'Hours' };
const POSITIVE_INTEGER = /^[1-9]\d*$/;

interface PresignedUrlModalProps {
  bucketName: string;
  object: ObjectRef;
  onDismiss: () => void;
}

export function PresignedUrlModal({ bucketName, object, onDismiss }: PresignedUrlModalProps) {
  const [unit, setUnit] = useState<TimeUnit>('minutes');
  const [amount, setAmount] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const create = useMutation<PresignedUrl, ApiError, number>({
    mutationFn: (expiresInSeconds) =>
      objectActionsApi.createPresignedUrl(bucketName, object, expiresInSeconds),
  });
  const maxAmount = MAX_PER_UNIT[unit];
  const isAmountValid = POSITIVE_INTEGER.test(amount) && Number(amount) <= maxAmount;
  const created = create.data;

  function submit(): void {
    setShowErrors(true);
    if (isAmountValid) create.mutate(Number(amount) * SECONDS_PER_UNIT[unit]);
  }

  return (
    <Modal
      visible
      size="medium"
      header={`Share "${getObjectName(object.key)}" with a presigned URL`}
      closeAriaLabel="Close"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant={created ? 'primary' : 'link'} onClick={onDismiss}>
              {created ? 'Close' : 'Cancel'}
            </Button>
            {!created && (
              <Button variant="primary" loading={create.isPending} onClick={submit}>
                Create presigned URL
              </Button>
            )}
          </SpaceBetween>
        </Box>
      }
    >
      {created ? (
        <SpaceBetween size="m">
          <Alert type="success" header="Successfully created presigned URL">
            The URL points to the emulator and expires on {formatDateTime(created.expiresAt)}.
          </Alert>
          <FormField label="Presigned URL" stretch>
            <CopyableValue label="Presigned URL" value={created.url} />
          </FormField>
        </SpaceBetween>
      ) : (
        <SpaceBetween size="m">
          <span>
            Presigned URLs are used to grant access to an object for a limited time. Anyone can
            access the object with this presigned URL until it expires, even if the bucket and
            object are private.
          </span>
          <FormField label="Time interval until the presigned URL expires">
            <RadioGroup
              value={unit}
              items={Object.entries(UNIT_LABELS).map(([value, label]) => ({ value, label }))}
              onChange={({ detail }) => setUnit(detail.value as TimeUnit)}
            />
          </FormField>
          <FormField
            label={`Number of ${unit}`}
            constraintText={`Must be between 1 and ${maxAmount}.`}
            errorText={
              showErrors && !isAmountValid
                ? `Enter a whole number between 1 and ${maxAmount}.`
                : undefined
            }
          >
            <Input
              value={amount}
              type="number"
              inputMode="numeric"
              onChange={({ detail }) => setAmount(detail.value)}
            />
          </FormField>
          {create.error && <Alert type="error">{create.error.message}</Alert>}
        </SpaceBetween>
      )}
    </Modal>
  );
}
