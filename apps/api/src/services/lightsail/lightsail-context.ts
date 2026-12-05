import type { LightsailClient } from '@aws-sdk/client-lightsail';
import type { S3Client } from '@aws-sdk/client-s3';
import type { Hono } from 'hono';

/**
 * What every Lightsail area router receives. Each getter returns a client that is rebuilt after
 * an emulator restart, so call it per request instead of keeping the result.
 */
export interface LightsailContext {
  lightsail: () => LightsailClient;
  /**
   * The emulator stores Lightsail buckets in its S3 store (not listed by S3 ListBuckets), so a
   * bucket's objects are read and written through the S3 API under the bucket's name.
   */
  s3: () => S3Client;
  /** The one Region the emulator serves, for example us-east-1. */
  region: string;
  /**
   * The emulator's host (127.0.0.1 by default). Database endpoints come back as 0.0.0.0, and a
   * client on this machine dials this host with the published port instead.
   */
  emulatorHost: string;
}

/** The signature of every routes.ts under lightsail/<area>/; each defines its full paths. */
export type LightsailAreaRoutes = (context: LightsailContext) => Hono;
