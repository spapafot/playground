import type { ACMClient } from '@aws-sdk/client-acm';
import type { APIGatewayClient } from '@aws-sdk/client-api-gateway';
import type { ApiGatewayV2Client } from '@aws-sdk/client-apigatewayv2';
import type { BedrockAgentCoreControlClient } from '@aws-sdk/client-bedrock-agentcore-control';
import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import type { EC2Client } from '@aws-sdk/client-ec2';
import type { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import type { IAMClient } from '@aws-sdk/client-iam';
import type { LambdaClient } from '@aws-sdk/client-lambda';
import type { S3Client } from '@aws-sdk/client-s3';
import type { WAFV2Client } from '@aws-sdk/client-wafv2';

/**
 * What every API Gateway area receives. Each getter returns a client that is rebuilt after an
 * emulator restart, so call it per request instead of keeping the result.
 */
export interface ApigatewayContext {
  /** REST APIs and the account-wide REST resources (usage plans, keys, domains ...). */
  rest: () => APIGatewayClient;
  /** HTTP and WebSocket APIs. */
  http: () => ApiGatewayV2Client;
  /** Its own Lambda client, so this module never depends on the Lambda module's code. */
  lambda: () => LambdaClient;
  /** Subnets and security groups for HTTP API VPC links. */
  ec2: () => EC2Client;
  /** Network load balancers for REST API VPC links. */
  elb: () => ElasticLoadBalancingV2Client;
  /** Roles API Gateway assumes, such as the account's CloudWatch Logs role. */
  iam: () => IAMClient;
  /** Certificates for custom domain names. */
  acm: () => ACMClient;
  /** AgentCore gateways, whose targets can serve a REST API stage as tools. */
  agentCore: () => BedrockAgentCoreControlClient;
  /** Mutual TLS truststores, read to check them before a custom domain name uses them. */
  s3: () => S3Client;
  /** The AWS/ApiGateway metrics of deployed APIs. */
  cloudwatch: () => CloudWatchClient;
  /** The web ACLs of REST API stages. */
  wafv2: () => WAFV2Client;
  /** Where the emulator serves deployed APIs: <endpoint>/_aws/execute-api. */
  executeApiBaseUrl: string;
  /** The one Region the emulator serves, for example us-east-1. */
  region: string;
}
