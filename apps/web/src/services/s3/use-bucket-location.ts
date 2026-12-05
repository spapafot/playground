import { useParams, useSearchParams } from 'react-router-dom';

import { PREFIX_PARAM } from './s3-paths';

export interface BucketLocation {
  bucketName: string;
  /** The folder on bucket-level pages; the full object key on the object page. */
  prefix: string;
}

/** Reads the bucket from the route and the folder or key from "?prefix=". */
export function useBucketLocation(): BucketLocation {
  const { bucket: bucketName = '' } = useParams();
  const [searchParams] = useSearchParams();
  return { bucketName, prefix: searchParams.get(PREFIX_PARAM) ?? '' };
}
