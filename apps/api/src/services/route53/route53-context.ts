import type { APIGatewayClient } from '@aws-sdk/client-api-gateway';
import type { ApiGatewayV2Client } from '@aws-sdk/client-apigatewayv2';
import type { CloudFrontClient } from '@aws-sdk/client-cloudfront';
import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import type { EC2Client } from '@aws-sdk/client-ec2';
import type { ElasticLoadBalancingClient } from '@aws-sdk/client-elastic-load-balancing';
import type { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import type { KMSClient } from '@aws-sdk/client-kms';
import type { Route53Client } from '@aws-sdk/client-route-53';

/** The clients of the services that the pages of Route 53 read. */
export interface Route53Context {
  route53: () => Route53Client;
  ec2: () => EC2Client;
  loadBalancing: () => ElasticLoadBalancingV2Client;
  classicLoadBalancing: () => ElasticLoadBalancingClient;
  restApis: () => APIGatewayClient;
  httpApis: () => ApiGatewayV2Client;
  cloudFront: () => CloudFrontClient;
  kms: () => KMSClient;
  cloudWatch: () => CloudWatchClient;
}
