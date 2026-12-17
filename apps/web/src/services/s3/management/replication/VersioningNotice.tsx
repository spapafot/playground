import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';

import { useReportError } from '../../../../shell/notifications';
import { useBucketProperties, usePutBucketVersioning } from '../../s3-queries';

interface VersioningNoticeProps {
  bucketName: string;
  /** Which end of the replication the bucket is. */
  role: 'source' | 'destination';
}

/** Offers to enable versioning on a bucket that replication can't use without it. */
export function VersioningNotice({ bucketName, role }: VersioningNoticeProps) {
  const reportError = useReportError();
  const { data: properties } = useBucketProperties(bucketName);
  const putVersioning = usePutBucketVersioning(bucketName);
  // A bucket that can't be read gets no notice here: saving the rule tells what is wrong with it
  const isMissing =
    properties?.versioning.status === 'ok' && properties.versioning.value.status !== 'Enabled';
  if (!isMissing) return null;

  return (
    <Alert
      type="warning"
      header={`Bucket "${bucketName}" doesn't have Bucket Versioning enabled`}
      action={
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
      }
    >
      {`Replication requires versioning to be enabled for the ${role} bucket.`}
    </Alert>
  );
}
