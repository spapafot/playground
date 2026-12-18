import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { useNotifications } from '../../../shell/notifications';
import { FormModal } from '../shared/FormModal';
import {
  hasReplicationErrors,
  MAX_REPLICATION_DESTINATIONS,
  replicationErrors,
} from './replication-form';
import { useTableBuckets } from './table-buckets-queries';
import type { ReplicationDestination, ReplicationInput } from './table-buckets-types';

interface ReplicationModalProps {
  title: string;
  initial: ReplicationInput | null;
  /** The source's own table bucket, which can't be a destination. */
  sourceBucketArn: string;
  mutation: Pick<
    UseMutationResult<void, ApiError, ReplicationInput>,
    'mutate' | 'isPending' | 'error'
  >;
  successMessage: string;
  onDismiss: () => void;
}

const NEW_DESTINATION: ReplicationDestination = { bucketArn: '', publishMetrics: false };

export function ReplicationModal({
  title,
  initial,
  sourceBucketArn,
  mutation,
  successMessage,
  onDismiss,
}: ReplicationModalProps) {
  const { notify } = useNotifications();
  const buckets = useTableBuckets();
  const [roleArn, setRoleArn] = useState(initial?.roleArn ?? '');
  const [destinations, setDestinations] = useState(initial?.destinations ?? [NEW_DESTINATION]);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const input = { roleArn: roleArn.trim(), destinations };
  const errors = replicationErrors(input);
  const bucketOptions = (buckets.data ?? [])
    // AWS keeps its own buckets, such as aws-s3, for its features, not as replicas
    .filter((bucket) => bucket.arn !== sourceBucketArn && !bucket.isAwsManaged)
    .map((bucket) => ({ value: bucket.arn, label: bucket.name }));

  function change(position: number, update: Partial<ReplicationDestination>): void {
    setDestinations((old) =>
      old.map((destination, at) => (at === position ? { ...destination, ...update } : destination)),
    );
  }

  function submit(): void {
    setIsSubmitted(true);
    if (hasReplicationErrors(errors)) return;
    mutation.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: successMessage });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      title={title}
      submitLabel={initial ? 'Save changes' : 'Create replication configuration'}
      errorHeader="Failed to save the replication configuration"
      error={mutation.error}
      isSubmitting={mutation.isPending}
      onSubmit={submit}
      onDismiss={onDismiss}
    >
      <FormField
        label="Destinations"
        description="The table buckets that receive read-only replicas of the tables."
        errorText={isSubmitted ? errors.list : undefined}
      >
        <AttributeEditor
          items={destinations}
          addButtonText="Add destination"
          removeButtonText="Remove"
          disableAddButton={destinations.length >= MAX_REPLICATION_DESTINATIONS}
          additionalInfo={`You can add up to ${MAX_REPLICATION_DESTINATIONS} destinations.`}
          empty="No destinations."
          onAddButtonClick={() => setDestinations((old) => [...old, NEW_DESTINATION])}
          onRemoveButtonClick={({ detail }) =>
            setDestinations((old) => old.filter((_, position) => position !== detail.itemIndex))
          }
          definition={[
            {
              label: 'Destination table bucket',
              errorText: (_, position) => (isSubmitted ? errors.destinations[position] : undefined),
              control: (destination, position) => (
                <Select
                  ariaLabel={`Destination table bucket ${position + 1}`}
                  placeholder="Choose a table bucket"
                  options={bucketOptions}
                  selectedOption={
                    bucketOptions.find((option) => option.value === destination.bucketArn) ?? null
                  }
                  statusType={buckets.isPending ? 'loading' : 'finished'}
                  loadingText="Loading table buckets"
                  empty="No other table buckets"
                  onChange={({ detail }) =>
                    change(position, { bucketArn: detail.selectedOption.value ?? '' })
                  }
                />
              ),
            },
            {
              label: 'Replication metrics',
              control: (destination, position) => (
                <Checkbox
                  checked={destination.publishMetrics}
                  onChange={({ detail }) => change(position, { publishMetrics: detail.checked })}
                >
                  Publish metrics
                </Checkbox>
              ),
            },
          ]}
        />
      </FormField>
      <FormField
        label="IAM role"
        description="The role that S3 Tables assumes to replicate the tables."
        errorText={isSubmitted ? errors.roleArn : undefined}
      >
        <Input
          value={roleArn}
          ariaLabel="IAM role ARN"
          placeholder="arn:aws:iam::111122223333:role/name"
          onChange={({ detail }) => setRoleArn(detail.value)}
        />
      </FormField>
    </FormModal>
  );
}
