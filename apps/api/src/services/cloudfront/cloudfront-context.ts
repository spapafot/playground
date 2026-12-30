import type { APIGatewayClient } from '@aws-sdk/client-api-gateway';
import type { ApiGatewayV2Client } from '@aws-sdk/client-apigatewayv2';
import type { CloudFrontClient } from '@aws-sdk/client-cloudfront';
import type { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import type { ElasticLoadBalancingClient } from '@aws-sdk/client-elastic-load-balancing';
import type { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import type { LambdaClient } from '@aws-sdk/client-lambda';
import type { S3Client } from '@aws-sdk/client-s3';
import type { WAFV2Client } from '@aws-sdk/client-wafv2';

/** The clients of CloudFront and of the services whose resources can be an origin. */
export interface CloudFrontContext {
  cloudFront: () => CloudFrontClient;
  s3: () => S3Client;
  /** For the web ACLs that check the requests of a distribution. */
  waf: () => WAFV2Client;
  /** For the deliveries that take the access logs of a distribution to a bucket. */
  logs: () => CloudWatchLogsClient;
  loadBalancing: () => ElasticLoadBalancingV2Client;
  classicLoadBalancing: () => ElasticLoadBalancingClient;
  restApis: () => APIGatewayClient;
  httpApis: () => ApiGatewayV2Client;
  lambda: () => LambdaClient;
}
