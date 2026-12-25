import Button from '@cloudscape-design/components/button';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { usePutBucketVersioning } from '../s3-queries';

/**
 * Turns versioning on without leaving the form that recommends or needs it. A bucket can't go
 * back to unversioned, so the button asks first.
 */
export function EnableVersioningButton({ bucketName }: { bucketName: string }) {
  const putVersioning = usePutBucketVersioning(bucketName);
  const [isConfirming, setIsConfirming] = useState(false);

  function enable(): void {
    putVersioning.mutate(true, { onSuccess: () => setIsConfirming(false) });
  }

  return (
    <>
      <Button
        formAction="none"
        onClick={() => {
          // An earlier failure must not greet the next attempt
          putVersioning.reset();
          setIsConfirming(true);
        }}
      >
        Enable Bucket Versioning
      </Button>
      {isConfirming && (
        <FormModal
          size="medium"
          header="Enable Bucket Versioning"
          saveLabel="Enable"
          saving={putVersioning.isPending}
          error={dialogFailure(putVersioning.error, 'Failed to enable Bucket Versioning')}
          onSave={enable}
          onDismiss={() => setIsConfirming(false)}
        >
          {`Enable Bucket Versioning for "${bucketName}"? After it is enabled, the bucket can't go back to an unversioned state. You can only suspend versioning.`}
        </FormModal>
      )}
    </>
  );
}
