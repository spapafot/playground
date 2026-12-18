import Button from '@cloudscape-design/components/button';

import { useReportError } from '../../../shell/notifications';
import { usePutBucketVersioning } from '../s3-queries';

/** Turns versioning on without leaving the form that recommends or needs it. */
export function EnableVersioningButton({ bucketName }: { bucketName: string }) {
  const reportError = useReportError();
  const putVersioning = usePutBucketVersioning(bucketName);
  return (
    <Button
      formAction="none"
      loading={putVersioning.isPending}
      onClick={() =>
        putVersioning.mutate(true, {
          onError: (error) => reportError(error, 'Failed to enable Bucket Versioning'),
        })
      }
    >
      Enable Bucket Versioning
    </Button>
  );
}
