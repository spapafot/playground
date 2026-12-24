import type { ReactNode } from 'react';

import { isNotFound } from '../../../api/client';
import type { Bucket } from '../../../api/types';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { s3Paths } from '../s3-paths';
import { useBucket } from '../s3-queries';

interface BucketGuardProps {
  bucketName: string;
  children: (bucket: Bucket) => ReactNode;
}

/** Renders a bucket-scoped page only once the bucket is known to exist. */
export function BucketGuard({ bucketName, children }: BucketGuardProps) {
  const { data: bucket, error, isPending, refetch } = useBucket(bucketName);

  if (isPending) {
    return <LoadingState text="Loading bucket" />;
  }
  if (error && isNotFound(error)) {
    return (
      <NotFoundState
        title="Bucket not found"
        message={`The bucket "${bucketName}" does not exist in the emulator.`}
        backHref={s3Paths.buckets}
        backText="View all buckets"
      />
    );
  }
  // A read that fails later keeps the page, and with it what was entered in a form
  if (error && !bucket) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="bucket" onRetry={() => void refetch()} />
    );
  }
  return <>{children(bucket)}</>;
}
