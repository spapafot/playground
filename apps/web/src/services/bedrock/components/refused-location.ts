import type { ApiError } from '../../../api/client';

/** The API's code for a location in a bucket that does not exist. */
const NO_BUCKET_CODE = 'NoSuchLocationBucket';

/** A save that the location field has to answer for. */
export interface RefusedLocation {
  s3Uri: string;
  message: string;
}

/** `s3Uri` is the one that the failed request sent. */
export function refusedLocation(
  error: ApiError | null,
  s3Uri: string | undefined,
): RefusedLocation | undefined {
  if (error?.code !== NO_BUCKET_CODE || s3Uri === undefined) return undefined;
  return { s3Uri, message: error.message };
}

/** The error for the location field, until the location changes. */
export function refusedLocationError(
  refused: RefusedLocation | undefined,
  s3Uri: string,
): string | undefined {
  return refused?.s3Uri === s3Uri ? refused.message : undefined;
}
