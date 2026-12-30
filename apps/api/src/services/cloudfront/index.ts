import { APIGatewayClient } from '@aws-sdk/client-api-gateway';
import { ApiGatewayV2Client } from '@aws-sdk/client-apigatewayv2';
import { CloudFrontClient } from '@aws-sdk/client-cloudfront';
import { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { ElasticLoadBalancingClient } from '@aws-sdk/client-elastic-load-balancing';
import { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { WAFV2Client } from '@aws-sdk/client-wafv2';
import type { ServiceModule } from '../service-module.js';
import { createCloudFrontRoutes } from './routes.js';

export const cloudFrontModule: ServiceModule = {
  id: 'cloudfront',
  name: 'CloudFront',
  resourceLabel: 'Distributions',
  create: ({ clients }) =>
    createCloudFrontRoutes({
      cloudFront: clients.provider('cloudfront', (base) => new CloudFrontClient(base)),
      s3: clients.s3,
      waf: clients.provider('cloudfront-waf', (base) => new WAFV2Client(base)),
      logs: clients.provider('cloudfront-logs', (base) => new CloudWatchLogsClient(base)),
      loadBalancing: clients.provider(
        'cloudfront-elbv2',
        (base) => new ElasticLoadBalancingV2Client(base),
      ),
      classicLoadBalancing: clients.provider(
        'cloudfront-elb',
        (base) => new ElasticLoadBalancingClient(base),
      ),
      restApis: clients.provider('cloudfront-apigateway', (base) => new APIGatewayClient(base)),
      httpApis: clients.provider('cloudfront-apigatewayv2', (base) => new ApiGatewayV2Client(base)),
      lambda: clients.provider('cloudfront-lambda', (base) => new LambdaClient(base)),
    }),
};
