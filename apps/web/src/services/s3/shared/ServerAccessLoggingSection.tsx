import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { saveFailure } from '../../../api/use-loaded-state';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { ChangedSettingAlert } from '../components/ChangedSettingAlert';
import { BucketSelect } from './BucketSelect';
import { isSameContent } from './is-same-content';
import {
  DATE_SOURCE_LABELS,
  type PartitionDateSource,
  type ServerAccessLogging,
} from './server-access-logging';
import { useLoadedValue } from './use-loaded-value';

/** Null stands for logging that is off. */
export interface LoggingChange {
  logging: ServerAccessLogging | null;
  loaded: ServerAccessLogging | null;
}

type LoggingMutation = Pick<
  UseMutationResult<unknown, ApiError, LoggingChange>,
  'mutate' | 'reset' | 'isPending' | 'error'
>;

interface ServerAccessLoggingSectionProps {
  /** Singular and lower case, for example "vector bucket". */
  resourceType: string;
  logging: ServerAccessLogging | null;
  mutation: LoggingMutation;
}

function EditLoggingModal({
  logging,
  mutation,
  onDismiss,
}: Omit<ServerAccessLoggingSectionProps, 'resourceType'> & { onDismiss: () => void }) {
  const { notify } = useNotifications();
  const [isEnabled, setIsEnabled] = useState(logging !== null);
  const [targetBucket, setTargetBucket] = useState(logging?.targetBucket ?? '');
  const [targetPrefix, setTargetPrefix] = useState(logging?.targetPrefix ?? '');
  const [dateSource, setDateSource] = useState<PartitionDateSource>(
    logging?.partitionDateSource ?? 'EventTime',
  );
  const { loaded, hasChanged, noteRefusal } = useLoadedValue(logging);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const bucketError = isEnabled && !targetBucket ? 'Choose a destination bucket.' : undefined;

  function submit(): void {
    setIsSubmitted(true);
    if (bucketError) return;
    const value = isEnabled
      ? { targetBucket, targetPrefix, partitionDateSource: dateSource }
      : null;
    if (!hasChanged && isSameContent(value, loaded)) {
      onDismiss();
      return;
    }
    mutation.mutate(
      { logging: value, loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Successfully edited server access logging' });
          onDismiss();
        },
        onError: noteRefusal,
      },
    );
  }

  return (
    <FormModal
      size="large"
      header="Edit server access logging"
      error={saveFailure(mutation.error, 'Failed to edit server access logging')}
      saving={mutation.isPending}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Server access logging">
          <RadioGroup
            value={isEnabled ? 'enable' : 'disable'}
            onChange={({ detail }) => setIsEnabled(detail.value === 'enable')}
            items={[
              { value: 'disable', label: 'Disable' },
              { value: 'enable', label: 'Enable' },
            ]}
          />
        </FormField>
        {isEnabled && (
          <SpaceBetween size="l">
            <FormField
              label="Destination bucket"
              description="A general purpose bucket in this account and Region that receives the log objects."
              errorText={isSubmitted ? bucketError : undefined}
            >
              <BucketSelect
                value={targetBucket}
                onChange={setTargetBucket}
                ariaLabel="Destination bucket"
                invalid={isSubmitted && Boolean(bucketError)}
              />
            </FormField>
            <FormField
              label={
                <>
                  Destination prefix - <i>optional</i>
                </>
              }
            >
              <Input
                value={targetPrefix}
                placeholder="logs/"
                onChange={({ detail }) => setTargetPrefix(detail.value)}
              />
            </FormField>
            <FormField
              label="Source of date used in log object key format"
              description="Log objects are stored under [DestinationPrefix][SourceAccountId]/[SourceRegion]/[SourceBucket]/[YYYY]/[MM]/[DD]/."
            >
              <RadioGroup
                value={dateSource}
                onChange={({ detail }) => setDateSource(detail.value as PartitionDateSource)}
                items={[
                  { value: 'EventTime', label: DATE_SOURCE_LABELS.EventTime },
                  { value: 'DeliveryTime', label: DATE_SOURCE_LABELS.DeliveryTime },
                ]}
              />
            </FormField>
          </SpaceBetween>
        )}
        {hasChanged && <ChangedSettingAlert setting="Server access logging" />}
      </SpaceBetween>
    </FormModal>
  );
}

/** The Properties section of a bucket type whose access logs go to a general purpose bucket. */
export function ServerAccessLoggingSection({
  resourceType,
  logging,
  mutation,
}: ServerAccessLoggingSectionProps) {
  const [isEditing, setIsEditing] = useState(false);

  function openEdit(): void {
    // Otherwise the dialog opens with the error of the last try
    mutation.reset();
    setIsEditing(true);
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description={`Log requests for access to your ${resourceType}.`}
          actions={
            <Button ariaLabel="Edit server access logging" onClick={openEdit}>
              Edit
            </Button>
          }
        >
          Server access logging
        </Header>
      }
    >
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Server access logging', value: logging ? 'Enabled' : 'Disabled' },
          ...(logging
            ? [
                {
                  label: 'Destination',
                  value: `s3://${logging.targetBucket}/${logging.targetPrefix}`,
                },
                {
                  label: 'Source of date used in log object key format',
                  value: DATE_SOURCE_LABELS[logging.partitionDateSource],
                },
              ]
            : []),
        ]}
      />
      {isEditing && (
        <EditLoggingModal
          logging={logging}
          mutation={mutation}
          onDismiss={() => setIsEditing(false)}
        />
      )}
    </Container>
  );
}
