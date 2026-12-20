import type { AccessAnalyzerClient } from '@aws-sdk/client-accessanalyzer';
import type { IAMClient } from '@aws-sdk/client-iam';
import type { STSClient } from '@aws-sdk/client-sts';
import type { Hono } from 'hono';

/**
 * What the IAM areas added after the split receive. Each getter returns a client that is rebuilt
 * after an emulator restart, so call it per request instead of keeping the result.
 */
export interface IamContext {
  iam: () => IAMClient;
  /** Access Analyzer is a separate service that the IAM console shows under "Access reports". */
  accessAnalyzer: () => AccessAnalyzerClient;
  /** Tells which identity Playground signs with, which the IAM pages must not lock out. */
  sts: () => STSClient;
}

/** The signature of the routes.ts of those areas; each defines its full paths. */
export type IamAreaRoutes = (context: IamContext) => Hono;
