import { ACMClient } from '@aws-sdk/client-acm';
import { APIGatewayClient } from '@aws-sdk/client-api-gateway';
import { ApiGatewayV2Client } from '@aws-sdk/client-apigatewayv2';
import { BedrockAgentCoreControlClient } from '@aws-sdk/client-bedrock-agentcore-control';
import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { EC2Client } from '@aws-sdk/client-ec2';
import { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import { IAMClient } from '@aws-sdk/client-iam';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { S3Client } from '@aws-sdk/client-s3';
import { WAFV2Client } from '@aws-sdk/client-wafv2';
import type { ApigatewayContext } from './apigateway-context.js';

export const TEST_EXECUTE_API_BASE_URL = 'https://127.0.0.1:9297/_aws/execute-api';
const TEST_CLIENT_CONFIG = {
  region: 'us-east-1',
  credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
};

/**
 * Real SDK clients for unit tests; mock them with aws-sdk-client-mock's mockClient(...), which
 * intercepts every instance.
 */
export function createTestApigatewayContext(): ApigatewayContext {
  const rest = new APIGatewayClient(TEST_CLIENT_CONFIG);
  const http = new ApiGatewayV2Client(TEST_CLIENT_CONFIG);
  const lambda = new LambdaClient(TEST_CLIENT_CONFIG);
  const ec2 = new EC2Client(TEST_CLIENT_CONFIG);
  const elb = new ElasticLoadBalancingV2Client(TEST_CLIENT_CONFIG);
  const iam = new IAMClient(TEST_CLIENT_CONFIG);
  const cloudwatch = new CloudWatchClient(TEST_CLIENT_CONFIG);
  const acm = new ACMClient(TEST_CLIENT_CONFIG);
  const agentCore = new BedrockAgentCoreControlClient(TEST_CLIENT_CONFIG);
  const s3 = new S3Client(TEST_CLIENT_CONFIG);
  const wafv2 = new WAFV2Client(TEST_CLIENT_CONFIG);
  return {
    rest: () => rest,
    http: () => http,
    lambda: () => lambda,
    ec2: () => ec2,
    elb: () => elb,
    iam: () => iam,
    cloudwatch: () => cloudwatch,
    acm: () => acm,
    agentCore: () => agentCore,
    s3: () => s3,
    wafv2: () => wafv2,
    executeApiBaseUrl: TEST_EXECUTE_API_BASE_URL,
    region: 'us-east-1',
  };
}
