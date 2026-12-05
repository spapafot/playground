import { request } from '../api/client';

const S3_URI_PATTERN = /^s3:\/\/[a-z0-9][a-z0-9.-]{1,61}[a-z0-9](\/.*)?$/;

export interface S3BucketOption {
  name: string;
  createdAt: string | null;
}

export function isS3Uri(value: string): boolean {
  return S3_URI_PATTERN.test(value);
}

/** "s3://bucket/" for a bucket chosen in the browser. */
export function bucketUri(bucketName: string): string {
  return `s3://${bucketName}/`;
}

/** ['<service>', 'shared', 's3-buckets'], under the service's own query keys. */
export function s3BucketsQueryKey(serviceId: string): readonly string[] {
  return [serviceId, 'shared', 's3-buckets'];
}

export async function listS3BucketOptions(serviceId: string): Promise<S3BucketOption[]> {
  return (await request<{ buckets: S3BucketOption[] }>(`/${serviceId}/s3-buckets`)).buckets;
}
