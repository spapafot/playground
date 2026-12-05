import type { IAMClient } from '@aws-sdk/client-iam';
import type { KMSClient } from '@aws-sdk/client-kms';
import type { PIClient } from '@aws-sdk/client-pi';
import type { RDSClient } from '@aws-sdk/client-rds';
import type { RDSDataClient } from '@aws-sdk/client-rds-data';
import type { S3Client } from '@aws-sdk/client-s3';
import type { SecretsManagerClient } from '@aws-sdk/client-secrets-manager';
import type { SNSClient } from '@aws-sdk/client-sns';
import type { Hono } from 'hono';

/**
 * What every RDS area router receives. Each getter returns a client that is rebuilt after an
 * emulator restart, so call it per request instead of keeping the result.
 */
export interface RdsContext {
  /** The RDS control plane: instances, clusters, snapshots, groups, proxies, events. */
  rds: () => RDSClient;
  /** The Data API, for the query editor. */
  rdsData: () => RDSDataClient;
  /** Secrets for the query editor and proxies, and the managed master user secret. */
  secretsManager: () => SecretsManagerClient;
  /** Performance Insights, for CloudWatch Database Insights. */
  pi: () => PIClient;
  /** For the proxy and export role pickers and the roles Playground creates for them. */
  iam: () => IAMClient;
  /** For the export bucket picker; the factory's shared S3 client (path-style). */
  s3: () => S3Client;
  /** For the export and encryption key pickers. */
  kms: () => KMSClient;
  /** For the event subscription topic picker. */
  sns: () => SNSClient;
  /**
   * The host Playground reaches the emulator on (127.0.0.1). The emulator publishes database
   * endpoints on its container bind address 0.0.0.0; see shared/endpoint.ts.
   */
  emulatorHost: string;
}

/** The signature of every routes.ts under rds/<area>/; each defines its full paths. */
export type RdsAreaRoutes = (context: RdsContext) => Hono;
