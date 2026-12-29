import { isS3Uri } from '../../../components/s3-location';

export interface S3Folder {
  bucket: string;
  /** Ends with a slash; empty for the bucket itself. */
  key: string;
}

/** The bucket or folder that the S3 URI names, or null while it names none. */
export function parseFolderUri(uri: string): S3Folder | null {
  if (!isS3Uri(uri.trim())) return null;
  const [bucket = '', ...segments] = uri.trim().replace('s3://', '').split('/');
  const key = segments.join('/').replace(/\/+$/, '');
  return { bucket, key: key ? `${key}/` : '' };
}
