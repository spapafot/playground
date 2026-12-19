import { isS3Uri } from '../../components/s3-location';

export interface S3Location {
  bucket: string;
  /** Without a leading slash; empty for the whole bucket. */
  prefix: string;
}

/** Splits "s3://bucket/prefix/" into the bucket and the prefix, or null when it isn't an S3 URI. */
export function parseS3Uri(uri: string): S3Location | null {
  const trimmed = uri.trim();
  if (!isS3Uri(trimmed)) {
    return null;
  }
  const path = trimmed.slice('s3://'.length);
  const slashIndex = path.indexOf('/');
  return slashIndex === -1
    ? { bucket: path, prefix: '' }
    : { bucket: path.slice(0, slashIndex), prefix: path.slice(slashIndex + 1) };
}

/** "s3://bucket/prefix", the form the S3 location fields show. */
export function formatS3Uri(bucket: string | null, prefix: string | null): string {
  if (!bucket) {
    return '-';
  }
  return `s3://${bucket}/${prefix ?? ''}`;
}

export function validateS3Uri(uri: string, purpose: string): string | undefined {
  if (!uri.trim()) {
    return `Choose or enter the S3 location ${purpose}.`;
  }
  return parseS3Uri(uri) ? undefined : 'Enter an S3 URI such as s3://bucket/prefix/.';
}

/** The last part of an export, import or bulk operation ARN, which the console calls its ID. */
export function idFromArn(arn: string): string {
  return arn.slice(arn.lastIndexOf('/') + 1);
}
