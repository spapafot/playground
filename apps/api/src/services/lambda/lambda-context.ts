import type { APIGatewayClient } from '@aws-sdk/client-api-gateway';
import type { ApiGatewayV2Client } from '@aws-sdk/client-apigatewayv2';
import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import type { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import type { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import type { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import type { EC2Client } from '@aws-sdk/client-ec2';
import type { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import type { EventBridgeClient } from '@aws-sdk/client-eventbridge';
import type { IAMClient } from '@aws-sdk/client-iam';
import type { IoTClient } from '@aws-sdk/client-iot';
import type { SchemasClient } from '@aws-sdk/client-schemas';
import type { LambdaClient } from '@aws-sdk/client-lambda';
import type { LambdaCoreClient } from '@aws-sdk/client-lambda-core';
import type { LambdaMicrovmsClient } from '@aws-sdk/client-lambda-microvms';
import type { LambdaWebClient } from '@aws-sdk/client-lambda-web';
import type { RDSClient } from '@aws-sdk/client-rds';
import type { S3Client } from '@aws-sdk/client-s3';
import type { SchedulerClient } from '@aws-sdk/client-scheduler';
import type { SNSClient } from '@aws-sdk/client-sns';
import type { SQSClient } from '@aws-sdk/client-sqs';
import type { Hono } from 'hono';

/**
 * What every Lambda area router receives. Each getter returns a client that is rebuilt after an
 * emulator restart, so call it per request instead of keeping the result.
 */
export interface LambdaContext {
  lambda: () => LambdaClient;
  /** Network connectors, which MicroVMs and Web Functions share. */
  lambdaCore: () => LambdaCoreClient;
  /** Web Functions; its timestamps are fixed up, see web-functions/web-client.ts. */
  lambdaWeb: () => LambdaWebClient;
  /** MicroVM images and MicroVMs. */
  lambdaMicrovms: () => LambdaMicrovmsClient;
  /** Execution roles, which Create function makes as the console does. */
  iam: () => IAMClient;
  logs: () => CloudWatchLogsClient;
  cloudWatch: () => CloudWatchClient;
  // The services a function reads from or sends to, for the pickers, triggers and destinations
  cognito: () => CognitoIdentityProviderClient;
  dynamoDb: () => DynamoDBClient;
  ec2: () => EC2Client;
  eventBridge: () => EventBridgeClient;
  /** Topic rules, which the AWS IoT trigger creates and deletes. */
  iot: () => IoTClient;
  /** The registry where the console keeps shareable test events. */
  schemas: () => SchemasClient;
  /** HTTP and WebSocket APIs; REST APIs have their own client. */
  httpApis: () => ApiGatewayV2Client;
  loadBalancing: () => ElasticLoadBalancingV2Client;
  rds: () => RDSClient;
  restApis: () => APIGatewayClient;
  s3: () => S3Client;
  scheduler: () => SchedulerClient;
  sns: () => SNSClient;
  sqs: () => SQSClient;
  /**
   * Fetches a package from the Location URL of GetFunction or GetLayerVersion, by default only
   * up to the size the code editor opens.
   */
  downloadArchive: (location: string, maxBytes?: number) => Promise<Uint8Array>;
  /** Where the emulator serves HTTP and REST APIs, followed by "/<api id>/<stage>". */
  executeApiBaseUrl: string;
  /** The one Region the emulator serves, for example us-east-1. */
  region: string;
  /** Delay between state checks while a function is being created or updated. */
  pollIntervalMs?: number;
  waitTimeoutMs?: number;
}

/** The signature of every routes.ts under lambda/<area>/; each defines its full paths. */
export type LambdaAreaRoutes = (context: LambdaContext) => Hono;
