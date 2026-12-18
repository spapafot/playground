import './s3-pages.css';

import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../components/FormActions';
import { InfoLink } from '../../components/InfoLink';
import { RouterLink } from '../../components/RouterLink';
import { useNotifications } from '../../shell/notifications';
import { ActionStatusView, DELETE_STATUS_LABELS } from './components/ActionStatusView';
import { BucketGuard } from './components/BucketGuard';
import { ConfirmationContainer, isConfirmed } from './components/ConfirmationContainer';
import { buildS3Uri } from './s3-format';
import { s3Paths } from './s3-paths';
import { useEmptyBucket } from './s3-queries';
import { useBucketLocation } from './use-bucket-location';

const CONFIRMATION_TEXT = 'permanently delete';

function EmptyBucketContent({ bucketName }: { bucketName: string }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const emptyBucket = useEmptyBucket();
  const [typedText, setTypedText] = useState('');
  const canEmpty = isConfirmed(typedText, CONFIRMATION_TEXT);

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (!canEmpty) {
      return;
    }
    emptyBucket.mutate(bucketName, {
      onSuccess: ({ failed }) => {
        if (failed.length === 0) {
          notify({ type: 'success', content: `Successfully emptied bucket "${bucketName}".` });
        }
      },
    });
  }

  if (emptyBucket.isSuccess) {
    return (
      <ContentLayout
        header={
          <Header
            variant="h1"
            actions={
              <Button variant="primary" onClick={() => navigate(s3Paths.buckets)}>
                Exit
              </Button>
            }
          >
            Empty bucket: status
          </Header>
        }
      >
        <ActionStatusView
          labels={DELETE_STATUS_LABELS}
          source={
            <RouterLink href={s3Paths.bucket(bucketName)}>{buildS3Uri(bucketName)}</RouterLink>
          }
          succeededCount={emptyBucket.data.deletedCount}
          failedCount={emptyBucket.data.failed.length}
          failures={emptyBucket.data.failed}
        />
      </ContentLayout>
    );
  }

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Empty bucket" />}>
          Empty bucket
        </Header>
      }
    >
      <form onSubmit={submit} noValidate>
        <Form
          errorText={emptyBucket.error?.message}
          actions={
            <FormActions
              submitLabel="Empty"
              isSubmitting={emptyBucket.isPending}
              isSubmitDisabled={!canEmpty}
              onCancel={() => navigate(s3Paths.buckets)}
            />
          }
        >
          <SpaceBetween size="l">
            <Alert type="warning">
              <ul className="s3-alert-list">
                <li>
                  Emptying the bucket deletes all objects in the bucket and can&apos;t be undone.
                </li>
                <li>
                  Objects added to the bucket while the empty bucket action is in progress might be
                  deleted.
                </li>
              </ul>
            </Alert>
            <ConfirmationContainer
              title={`Permanently delete all objects in bucket "${bucketName}"?`}
              label="To confirm deletion, type permanently delete in the text input field."
              expectedText={CONFIRMATION_TEXT}
              value={typedText}
              onChange={setTypedText}
            />
          </SpaceBetween>
        </Form>
      </form>
    </ContentLayout>
  );
}

export function EmptyBucketPage() {
  const { bucketName } = useBucketLocation();

  return (
    <BucketGuard bucketName={bucketName}>
      {(bucket) => <EmptyBucketContent bucketName={bucket.name} />}
    </BucketGuard>
  );
}
