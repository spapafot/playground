import './s3-pages.css';

import Alert from '@cloudscape-design/components/alert';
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
import { BucketGuard } from './components/BucketGuard';
import { ConfirmationContainer, isConfirmed } from './components/ConfirmationContainer';
import { s3Paths } from './s3-paths';
import { useDeleteBucket, useFirstObjectsPage } from './s3-queries';
import { useBucketLocation } from './use-bucket-location';

const BUCKET_NOT_EMPTY_CODE = 'BucketNotEmpty';

function DeleteBucketForm({ bucketName }: { bucketName: string }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const deleteBucket = useDeleteBucket();
  const { data: firstPage } = useFirstObjectsPage(bucketName);
  const [typedText, setTypedText] = useState('');

  const hasObjects =
    firstPage !== undefined && firstPage.folders.length + firstPage.objects.length > 0;
  // The listing can be stale or unsupported, so the emulator's own refusal counts as well.
  const wasRefusedAsNotEmpty = deleteBucket.error?.code === BUCKET_NOT_EMPTY_CODE;
  const isNotEmpty = hasObjects || wasRefusedAsNotEmpty;
  const formError = deleteBucket.error && !wasRefusedAsNotEmpty ? deleteBucket.error.message : null;
  const canDelete = isConfirmed(typedText, bucketName) && !isNotEmpty;

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (!canDelete) {
      return;
    }
    deleteBucket.mutate(bucketName, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully deleted bucket "${bucketName}".` });
        navigate(s3Paths.buckets);
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        errorText={formError}
        actions={
          <FormActions
            submitLabel="Delete bucket"
            isSubmitting={deleteBucket.isPending}
            isSubmitDisabled={!canDelete}
            onCancel={() => navigate(s3Paths.buckets)}
          />
        }
      >
        <SpaceBetween size="l">
          <Alert type="warning">
            <ul className="s3-alert-list">
              <li>Deleting a bucket can&apos;t be undone.</li>
              <li>
                Bucket names are unique. If you delete a bucket, another AWS user can use the name.
              </li>
            </ul>
          </Alert>
          {isNotEmpty && (
            <Alert type="error">
              This bucket is not empty. Buckets must be empty before they can be deleted.{' '}
              <RouterLink href={s3Paths.emptyBucket(bucketName)}>Empty bucket</RouterLink>
            </Alert>
          )}
          <ConfirmationContainer
            title={`Delete bucket "${bucketName}"?`}
            label="To confirm deletion, enter the name of the bucket in the text input field."
            expectedText={bucketName}
            value={typedText}
            onChange={setTypedText}
          />
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function DeleteBucketPage() {
  const { bucketName } = useBucketLocation();

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Delete bucket" />}>
          Delete bucket
        </Header>
      }
    >
      <BucketGuard bucketName={bucketName}>
        {(bucket) => <DeleteBucketForm bucketName={bucket.name} />}
      </BucketGuard>
    </ContentLayout>
  );
}
