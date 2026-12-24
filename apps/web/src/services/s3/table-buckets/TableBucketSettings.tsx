import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';

import { saveFailure } from '../../../api/use-loaded-state';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { ServerAccessLoggingSection } from '../shared/ServerAccessLoggingSection';
import { ReplicationSection } from './ReplicationSection';
import { useSetTableBucketStorageClass } from './table-buckets-queries';
import { STORAGE_CLASS_NAMES } from './table-buckets-text';
import type { TableBucketDetail, TableStorageClass } from './table-buckets-types';
import {
  useDeleteTableBucketReplication,
  usePutTableBucketLogging,
  usePutTableBucketReplication,
  useRequestMetrics,
  useSetRequestMetrics,
  useTableBucketLogging,
  useTableBucketReplication,
} from './table-settings-queries';

export function EditStorageClassModal({
  bucket,
  onDismiss,
}: {
  bucket: TableBucketDetail;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const setStorageClass = useSetTableBucketStorageClass(bucket.name);
  const [openedClass] = useState<TableStorageClass>(
    bucket.storageClass === 'INTELLIGENT_TIERING' ? 'INTELLIGENT_TIERING' : 'STANDARD',
  );
  const [storageClass, setChoice] = useState(openedClass);

  function submit(): void {
    if (storageClass === openedClass) {
      onDismiss();
      return;
    }
    setStorageClass.mutate(storageClass, {
      onSuccess: () => {
        notify({ type: 'success', content: 'Successfully edited the default storage class' });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      size="large"
      header="Edit default storage class"
      error={saveFailure(setStorageClass.error, 'Failed to edit the default storage class')}
      saving={setStorageClass.isPending}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <FormField
        label="Default storage class"
        description="The storage class of new tables. Tables that exist keep theirs."
      >
        <RadioGroup
          value={storageClass}
          onChange={({ detail }) => setChoice(detail.value as TableStorageClass)}
          items={Object.entries(STORAGE_CLASS_NAMES).map(([value, label]) => ({ value, label }))}
        />
      </FormField>
    </FormModal>
  );
}

/** Server access logging, which loads apart from the bucket's other properties. */
export function TableBucketLoggingSection({ bucketName }: { bucketName: string }) {
  const query = useTableBucketLogging(bucketName);
  const putLogging = usePutTableBucketLogging(bucketName);

  if (query.isPending) return <StatusIndicator type="loading">Loading logging</StatusIndicator>;
  if (query.error) return <Box color="text-status-error">{query.error.message}</Box>;
  return (
    <ServerAccessLoggingSection
      resourceType="table bucket"
      logging={query.data}
      mutation={putLogging}
    />
  );
}

function EditRequestMetricsModal({
  bucketName,
  isEnabled,
  onDismiss,
}: {
  bucketName: string;
  isEnabled: boolean;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const setMetrics = useSetRequestMetrics(bucketName);
  const [choice, setChoice] = useState(isEnabled ? 'enabled' : 'disabled');

  function submit(): void {
    setMetrics.mutate(choice === 'enabled', {
      onSuccess: () => {
        notify({ type: 'success', content: 'Successfully edited request metrics' });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      size="large"
      header="Edit request metrics"
      error={saveFailure(setMetrics.error, 'Failed to edit request metrics')}
      saving={setMetrics.isPending}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <FormField label="Request metrics">
        <RadioGroup
          value={choice}
          onChange={({ detail }) => setChoice(detail.value)}
          items={[
            { value: 'enabled', label: 'Enabled' },
            { value: 'disabled', label: 'Disabled' },
          ]}
        />
      </FormField>
    </FormModal>
  );
}

export function TableBucketMetricsTab({ bucketName }: { bucketName: string }) {
  const query = useRequestMetrics(bucketName);
  const [isEditing, setIsEditing] = useState(false);

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="CloudWatch request metrics for the whole table bucket, such as the number of reads and writes."
          actions={
            <Button
              ariaLabel="Edit request metrics"
              disabled={query.data === undefined}
              onClick={() => setIsEditing(true)}
            >
              Edit
            </Button>
          }
        >
          Request metrics
        </Header>
      }
    >
      {query.error ? (
        <Box color="text-status-error">{query.error.message}</Box>
      ) : (
        <KeyValuePairs
          items={[
            {
              label: 'Request metrics',
              value: query.isPending ? (
                <StatusIndicator type="loading">Loading</StatusIndicator>
              ) : query.data ? (
                'Enabled'
              ) : (
                'Disabled'
              ),
            },
          ]}
        />
      )}
      {isEditing && query.data !== undefined && (
        <EditRequestMetricsModal
          bucketName={bucketName}
          isEnabled={query.data}
          onDismiss={() => setIsEditing(false)}
        />
      )}
    </Container>
  );
}

export function TableBucketManagementTab({ bucket }: { bucket: TableBucketDetail }) {
  const query = useTableBucketReplication(bucket.name);
  const putReplication = usePutTableBucketReplication(bucket.name);
  const deleteReplication = useDeleteTableBucketReplication(bucket.name);

  if (query.isPending) return <StatusIndicator type="loading">Loading replication</StatusIndicator>;
  if (query.error) return <Box color="text-status-error">{query.error.message}</Box>;
  return (
    <SpaceBetween size="l">
      <ReplicationSection
        title="Table bucket replication configuration"
        description="Replicates every table of this bucket to other table buckets as read-only replicas."
        emptyText="This table bucket isn't replicated."
        configuration={query.data}
        sourceBucketArn={bucket.arn}
        putMutation={putReplication}
        deleteMutation={deleteReplication}
      />
    </SpaceBetween>
  );
}
