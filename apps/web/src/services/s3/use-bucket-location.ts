import { useParams, useSearchParams } from 'react-router-dom';

import { PREFIX_PARAM, VERSION_PARAM } from './s3-paths';
import type { ObjectRef } from './s3-types';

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

export interface ObjectLocation {
  bucketName: string;
  object: ObjectRef;
}

/** Reads the object of a page about one object from "?prefix=" and "versionId=". */
export function useObjectLocation(): ObjectLocation {
  const { bucketName, prefix } = useBucketLocation();
  const [searchParams] = useSearchParams();
  const versionId = searchParams.get(VERSION_PARAM) ?? undefined;
  return { bucketName, object: { key: prefix, versionId } };
}
