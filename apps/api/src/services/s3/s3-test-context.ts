import { S3Client } from '@aws-sdk/client-s3';
import type { S3Context } from './s3-context.js';

const TEST_CLIENT_CONFIG = {
  region: 'us-east-1',
  credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
};

/**
 * Real SDK clients for unit tests; mock them with aws-sdk-client-mock's mockClient(S3Client),
 * which intercepts every instance.
 */
export function createTestS3Context(): S3Context {
  const s3 = new S3Client(TEST_CLIENT_CONFIG);
  return { s3: () => s3, region: 'us-east-1' };
}

/** An S3 error as the SDK throws it. */
export function awsError(name: string, httpStatusCode: number, message = name): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode } });
}
