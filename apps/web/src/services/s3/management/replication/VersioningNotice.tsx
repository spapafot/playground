import Alert from '@cloudscape-design/components/alert';

import { EnableVersioningButton } from '../../components/EnableVersioningButton';
import { useBucketProperties } from '../../s3-queries';

interface VersioningNoticeProps {
  bucketName: string;
  /** Which end of the replication the bucket is. */
  role: 'source' | 'destination';
}

/** Offers to enable versioning on a bucket that replication can't use without it. */
export function VersioningNotice({ bucketName, role }: VersioningNoticeProps) {
  const { data: properties } = useBucketProperties(bucketName);
  // A bucket that can't be read gets no notice here: saving the rule tells what is wrong with it
  const isMissing =
    properties?.versioning.status === 'ok' && properties.versioning.value.status !== 'Enabled';
  if (!isMissing) return null;

  return (
    <Alert
      type="warning"
      header={`Bucket "${bucketName}" doesn't have Bucket Versioning enabled`}
      action={<EnableVersioningButton bucketName={bucketName} />}
    >
      {`Replication requires versioning to be enabled for the ${role} bucket.`}
    </Alert>
  );
}
