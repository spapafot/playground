import { APIGatewayClient } from '@aws-sdk/client-api-gateway';
import { ApiGatewayV2Client } from '@aws-sdk/client-apigatewayv2';
import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { EC2Client } from '@aws-sdk/client-ec2';
import { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import { EventBridgeClient } from '@aws-sdk/client-eventbridge';
import { IAMClient } from '@aws-sdk/client-iam';
import {
  type FunctionConfiguration,
  LambdaClient,
  ResourceNotFoundException,
} from '@aws-sdk/client-lambda';
import { IoTClient } from '@aws-sdk/client-iot';
import { SchemasClient } from '@aws-sdk/client-schemas';
import { LambdaCoreClient } from '@aws-sdk/client-lambda-core';
import { LambdaMicrovmsClient } from '@aws-sdk/client-lambda-microvms';
import { LambdaWebClient } from '@aws-sdk/client-lambda-web';
import { RDSClient } from '@aws-sdk/client-rds';
import { S3Client } from '@aws-sdk/client-s3';
import { SchedulerClient } from '@aws-sdk/client-scheduler';
import { SNSClient } from '@aws-sdk/client-sns';
import { SQSClient } from '@aws-sdk/client-sqs';
import type { Hono } from 'hono';
import { toApiError } from '../../emulator/errors.js';
import type { LambdaContext } from './lambda-context.js';

const HTTP_NO_CONTENT = 204;
const TEST_CLIENT_CONFIG = {
  region: 'us-east-1',
  credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
};

export const TEST_REGION = 'us-east-1';
export const TEST_ACCOUNT_ID = '000000000000';
export const TEST_FUNCTION_NAME = 'my-function';
export const TEST_FUNCTION_ARN = `arn:aws:lambda:${TEST_REGION}:${TEST_ACCOUNT_ID}:function:${TEST_FUNCTION_NAME}`;
export const TEST_ROLE_ARN = `arn:aws:iam::${TEST_ACCOUNT_ID}:role/service-role/existing-role`;

/**
 * Real SDK clients for unit tests; mock them with aws-sdk-client-mock's
 * mockClient(LambdaClient), which intercepts every instance.
 */
export function createTestLambdaContext(overrides: Partial<LambdaContext> = {}): LambdaContext {
  const lambda = new LambdaClient(TEST_CLIENT_CONFIG);
  const lambdaCore = new LambdaCoreClient(TEST_CLIENT_CONFIG);
  const lambdaWeb = new LambdaWebClient(TEST_CLIENT_CONFIG);
  const lambdaMicrovms = new LambdaMicrovmsClient(TEST_CLIENT_CONFIG);
  const iam = new IAMClient(TEST_CLIENT_CONFIG);
  const logs = new CloudWatchLogsClient(TEST_CLIENT_CONFIG);
  const cloudWatch = new CloudWatchClient(TEST_CLIENT_CONFIG);
  const ec2 = new EC2Client(TEST_CLIENT_CONFIG);
  const rds = new RDSClient(TEST_CLIENT_CONFIG);
  const eventBridge = new EventBridgeClient(TEST_CLIENT_CONFIG);
  const iot = new IoTClient(TEST_CLIENT_CONFIG);
  const schemas = new SchemasClient(TEST_CLIENT_CONFIG);
  const s3 = new S3Client(TEST_CLIENT_CONFIG);
  const sns = new SNSClient(TEST_CLIENT_CONFIG);
  const sqs = new SQSClient(TEST_CLIENT_CONFIG);
  const cognito = new CognitoIdentityProviderClient(TEST_CLIENT_CONFIG);
  const dynamoDb = new DynamoDBClient(TEST_CLIENT_CONFIG);
  const httpApis = new ApiGatewayV2Client(TEST_CLIENT_CONFIG);
  const restApis = new APIGatewayClient(TEST_CLIENT_CONFIG);
  const loadBalancing = new ElasticLoadBalancingV2Client(TEST_CLIENT_CONFIG);
  const scheduler = new SchedulerClient(TEST_CLIENT_CONFIG);
  return {
    lambda: () => lambda,
    lambdaCore: () => lambdaCore,
    lambdaWeb: () => lambdaWeb,
    lambdaMicrovms: () => lambdaMicrovms,
    iam: () => iam,
    logs: () => logs,
    cloudWatch: () => cloudWatch,
    ec2: () => ec2,
    rds: () => rds,
    eventBridge: () => eventBridge,
    iot: () => iot,
    schemas: () => schemas,
    s3: () => s3,
    sns: () => sns,
    sqs: () => sqs,
    cognito: () => cognito,
    dynamoDb: () => dynamoDb,
    httpApis: () => httpApis,
    restApis: () => restApis,
    loadBalancing: () => loadBalancing,
    scheduler: () => scheduler,
    executeApiBaseUrl: 'https://127.0.0.1:9297/_aws/execute-api',
    downloadArchive: () => Promise.reject(new Error('This test has no archive to download')),
    region: TEST_REGION,
    pollIntervalMs: 0,
    ...overrides,
  };
}

/** The answer of GetFunctionConfiguration for a function that is ready. */
export function activeConfiguration(
  overrides: Partial<FunctionConfiguration> = {},
): FunctionConfiguration {
  return {
    FunctionName: TEST_FUNCTION_NAME,
    FunctionArn: TEST_FUNCTION_ARN,
    Runtime: 'nodejs22.x',
    Role: TEST_ROLE_ARN,
    Handler: 'index.handler',
    LastModified: '2026-11-14T17:12:16.268+0000',
    State: 'Active',
    LastUpdateStatus: 'Successful',
    Version: '$LATEST',
    ...overrides,
  };
}

export function lambdaNotFound(message = 'Function not found'): ResourceNotFoundException {
  return new ResourceNotFoundException({ message, $metadata: {} });
}

/** Adds the app's error mapping, so a test sees the status the web would (404, 409). */
export function withApiErrors(routes: Hono): Hono {
  routes.onError((error, c) => {
    const apiError = toApiError(error);
    return c.json({ error: { code: apiError.code, message: apiError.message } }, apiError.status);
  });
  return routes;
}

export interface RouteResponse {
  status: number;
  body: Record<string, unknown> | null;
}

/** Calls a route with an optional JSON body; a 204 answers with a null body. */
export async function callRoute(
  routes: Hono,
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<RouteResponse> {
  const response = await routes.request(path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const responseBody = response.status === HTTP_NO_CONTENT ? null : await response.json();
  return { status: response.status, body: responseBody as Record<string, unknown> | null };
}
