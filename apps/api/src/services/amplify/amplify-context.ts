import type { AmplifyClient } from '@aws-sdk/client-amplify';
import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import type { S3Client } from '@aws-sdk/client-s3';
import type { SNSClient } from '@aws-sdk/client-sns';
import type { WAFV2Client } from '@aws-sdk/client-wafv2';
import type { NodeHttpHandler } from '@smithy/node-http-handler';
import type { Hono } from 'hono';

/**
 * What every Amplify area router receives. Each getter returns an object that is rebuilt after
 * an emulator restart, so call it per request instead of keeping the result.
 */
export interface AmplifyContext {
  amplify: () => AmplifyClient;
  /** For the S3 deployment source picker and the bucket policy Amplify needs to read it. */
  s3: () => S3Client;
  /** Alarms on the AWS/AmplifyHosting metrics, and the Metrics page. */
  cloudwatch: () => CloudWatchClient;
  /** Build notification topics and alarm topics. */
  sns: () => SNSClient;
  /** The firewall: web ACLs associated with an app. */
  wafv2: () => WAFV2Client;
  /**
   * The emulator's HTTPS handler (it trusts the emulator CA), for plain requests such as the
   * PUT of a deployment zip to its upload URL and the GET of a job's log, both on the emulator.
   */
  emulatorHttp: () => NodeHttpHandler;
  /** For example https://127.0.0.1:9297. URLs on any other host are never fetched. */
  emulatorEndpoint: string;
  /** The port that serves the branch sites, see hosted-sites.ts. */
  apiPort: number;
}

/** The signature of every routes.ts under amplify/<area>/; each defines its full paths. */
export type AmplifyAreaRoutes = (context: AmplifyContext) => Hono;
