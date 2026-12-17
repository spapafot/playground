import type { AccessAnalyzerClient } from '@aws-sdk/client-accessanalyzer';
import type { IAMClient } from '@aws-sdk/client-iam';
import type { S3Client } from '@aws-sdk/client-s3';
import type { S3ControlClient } from '@aws-sdk/client-s3-control';
import type { S3FilesClient } from '@aws-sdk/client-s3files';
import type { S3TablesClient } from '@aws-sdk/client-s3tables';
import type { S3VectorsClient } from '@aws-sdk/client-s3vectors';
import type { Hono } from 'hono';

/**
 * What every S3 area router (access points, table buckets, ...) receives. Each client getter
 * returns a client that is rebuilt after an emulator restart, so call it per request.
 */
export interface S3AreaContext {
  s3: () => S3Client;
  s3Control: () => S3ControlClient;
  s3Tables: () => S3TablesClient;
  s3Vectors: () => S3VectorsClient;
  s3Files: () => S3FilesClient;
  accessAnalyzer: () => AccessAnalyzerClient;
  iam: () => IAMClient;
  /** The emulator's account ID, which every S3 Control call has to name. */
  accountId: () => Promise<string>;
  region: string;
}

/** The signature of every routes.ts under s3/<area>/; each defines its full paths. */
export type S3AreaRoutes = (context: S3AreaContext) => Hono;
