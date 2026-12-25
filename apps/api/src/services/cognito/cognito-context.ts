import type { CognitoIdentityClient } from '@aws-sdk/client-cognito-identity';
import type { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import type { IAMClient } from '@aws-sdk/client-iam';
import type { LambdaClient } from '@aws-sdk/client-lambda';
import type { WAFV2Client } from '@aws-sdk/client-wafv2';
import type { NodeHttpHandler } from '@smithy/node-http-handler';
import type { Hono } from 'hono';

/**
 * What every Cognito area router receives. Each getter returns an object that is rebuilt after
 * an emulator restart, so call it per request instead of keeping the result.
 */
export interface CognitoContext {
  cognito: () => CognitoIdentityProviderClient;
  /** Identity pools have an API of their own. */
  cognitoIdentity: () => CognitoIdentityClient;
  /** For role pickers and the roles Cognito needs (SMS, user import, identity pools); IAM keeps its own client. */
  iam: () => IAMClient;
  /** The permission of a user pool to invoke the functions of its triggers. */
  lambda: () => LambdaClient;
  /** The web ACL of a user pool. */
  wafv2: () => WAFV2Client;
  /**
   * The emulator's HTTPS handler (it trusts the emulator CA), for plain requests such as the
   * PUT of a user import CSV to the job's pre-signed URL on the emulator host.
   */
  emulatorHttp: () => NodeHttpHandler;
  /** For example https://127.0.0.1:9297; the emulator serves each pool's well-known endpoints. */
  emulatorEndpoint: string;
}

/** The signature of every routes.ts under cognito/<area>/; each defines its full paths. */
export type CognitoAreaRoutes = (context: CognitoContext) => Hono;
