import type { S3Client } from '@aws-sdk/client-s3';
import type { Hono } from 'hono';

/**
 * What every S3 area router receives. Each getter returns a client that is rebuilt after an
 * emulator restart, so call it per request instead of keeping the result.
 */
export interface S3Context {
  s3: () => S3Client;
  /** The one Region the emulator serves, for example us-east-1. */
  region: string;
}

/** The signature of every routes.ts under s3/<area>/; each defines its full paths. */
export type S3AreaRoutes = (context: S3Context) => Hono;
