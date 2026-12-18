const S3_URI_PATTERN = /^s3:\/\/([a-z0-9][a-z0-9.-]{1,61}[a-z0-9])\/?(.*)$/;

export interface S3Uri {
  bucket: string;
  /** Empty for the bucket itself. */
  prefix: string;
}

/** Splits "s3://bucket/prefix", or returns null when the text is not such a URI. */
export function parseS3Uri(uri: string): S3Uri | null {
  const match = S3_URI_PATTERN.exec(uri.trim());
  return match ? { bucket: match[1] ?? '', prefix: match[2] ?? '' } : null;
}
