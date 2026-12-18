import type { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import type { KMSClient } from '@aws-sdk/client-kms';
import type { Hono } from 'hono';

/**
 * What every DynamoDB area receives. Each getter returns a client that is rebuilt after an
 * emulator restart, so call it per request instead of keeping the result.
 */
export interface DynamodbContext {
  dynamodb: () => DynamoDBClient;
  /** Tells AWS managed keys from customer managed ones and checks a chosen key exists. */
  kms: () => KMSClient;
}

/** The signature of every routes.ts under dynamodb/<area>/; each defines its full paths. */
export type DynamodbAreaRoutes = (context: DynamodbContext) => Hono;
