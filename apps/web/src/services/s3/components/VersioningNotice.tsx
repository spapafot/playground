import Alert from '@cloudscape-design/components/alert';

import { useBucketProperties } from '../s3-queries';
import { EnableVersioningButton } from './EnableVersioningButton';

interface VersioningNoticeProps {
  bucketName: string;
  /** What needs versioning, for example "Replication requires versioning ...". */
  requirement: string;
}

/** Offers to enable versioning on a bucket that a feature can't use without it. */
export function VersioningNotice({ bucketName, requirement }: VersioningNoticeProps) {
  const { data: properties } = useBucketProperties(bucketName);
  // A bucket that can't be read gets no notice here: saving tells what is wrong with it
  const isMissing =
    properties?.versioning.status === 'ok' && properties.versioning.value.status !== 'Enabled';
  if (!isMissing) return null;

  return (
    <Alert
      type="warning"
      header={`Bucket "${bucketName}" doesn't have Bucket Versioning enabled`}
      action={<EnableVersioningButton bucketName={bucketName} />}
    >
      {requirement}
    </Alert>
  );
}
