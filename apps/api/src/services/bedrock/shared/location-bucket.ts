import { HeadBucketCommand, S3ServiceException } from '@aws-sdk/client-s3';
import type { BedrockContext } from '../bedrock-context.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;

/**
 * Refuses an S3 URI whose bucket does not exist. Bedrock saves it for a data source and then finds
 * no files, and for the output of a job it says no more than that a parameter is invalid.
 */
export async function assertLocationBucket(context: BedrockContext, s3Uri: string): Promise<void> {
  const bucket = new URL(s3Uri).host;
  try {
    await context.s3().send(new HeadBucketCommand({ Bucket: bucket }));
  } catch (error) {
    const isMissing =
      error instanceof S3ServiceException && error.$metadata.httpStatusCode === HTTP_NOT_FOUND;
    if (!isMissing) throw error;
    // The form shows this error at the field of the location
    throw Object.assign(new Error(`The bucket ${bucket} does not exist.`), {
      name: 'NoSuchLocationBucket',
      $metadata: { httpStatusCode: HTTP_BAD_REQUEST },
    });
  }
}
