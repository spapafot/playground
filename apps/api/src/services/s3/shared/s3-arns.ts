const BUCKET_ARN_PREFIX = 'arn:aws:s3:::';

export function bucketArn(bucket: string): string {
  return `${BUCKET_ARN_PREFIX}${bucket}`;
}

export function objectArn(bucket: string, key: string): string {
  return `${bucketArn(bucket)}/${key}`;
}

/** "demo" from "arn:aws:s3:::demo". Other text is returned as it is. */
export function bucketNameFromArn(arn: string | undefined): string {
  return (arn ?? '').replace(BUCKET_ARN_PREFIX, '');
}
