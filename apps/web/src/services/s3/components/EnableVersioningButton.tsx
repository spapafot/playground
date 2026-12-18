import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useReportError } from '../../../shell/notifications';
import { usePutBucketVersioning } from '../s3-queries';

/**
 * Turns versioning on without leaving the form that recommends or needs it. A bucket can't go
 * back to unversioned, so the button asks first.
 */
export function EnableVersioningButton({ bucketName }: { bucketName: string }) {
  const reportError = useReportError();
  const putVersioning = usePutBucketVersioning(bucketName);
  const [isConfirming, setIsConfirming] = useState(false);

  function enable(): void {
    putVersioning.mutate(true, {
      onSuccess: () => setIsConfirming(false),
      onError: (error) => {
        setIsConfirming(false);
        reportError(error, 'Failed to enable Bucket Versioning');
      },
    });
  }

  return (
    <>
      <Button
        formAction="none"
        loading={putVersioning.isPending}
        onClick={() => setIsConfirming(true)}
      >
        Enable Bucket Versioning
      </Button>
      <Modal
        visible={isConfirming}
        header="Enable Bucket Versioning"
        closeAriaLabel="Close dialog"
        onDismiss={() => setIsConfirming(false)}
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" formAction="none" onClick={() => setIsConfirming(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                formAction="none"
                loading={putVersioning.isPending}
                onClick={enable}
              >
                Enable
              </Button>
            </SpaceBetween>
          </Box>
        }
      >
        {`Enable Bucket Versioning for "${bucketName}"? After it is enabled, the bucket can't go back to an unversioned state. You can only suspend versioning.`}
      </Modal>
    </>
  );
}
