import { APIGatewayClient } from '@aws-sdk/client-api-gateway';
import { ApiGatewayV2Client } from '@aws-sdk/client-apigatewayv2';
import { CloudFrontClient } from '@aws-sdk/client-cloudfront';
import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { EC2Client } from '@aws-sdk/client-ec2';
import { ElasticLoadBalancingClient } from '@aws-sdk/client-elastic-load-balancing';
import { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import { KMSClient } from '@aws-sdk/client-kms';
import { Route53Client } from '@aws-sdk/client-route-53';
import type { ServiceModule } from '../service-module.js';
import { createHostedZonesService } from './hosted-zones/hosted-zones-service.js';
import type { Route53Context } from './route53-context.js';
import { createRoute53Routes } from './routes.js';
import { createTagsService } from './tags/tags-service.js';

export const route53Module: ServiceModule = {
  id: 'route53',
  name: 'Route 53',
  resourceLabel: 'Hosted zones',
  create: ({ clients }) => {
    const context: Route53Context = {
      route53: clients.provider('route53', (base) => new Route53Client(base)),
      ec2: clients.provider('route53-ec2', (base) => new EC2Client(base)),
      loadBalancing: clients.provider(
        'route53-elbv2',
        (base) => new ElasticLoadBalancingV2Client(base),
      ),
      classicLoadBalancing: clients.provider(
        'route53-elb',
        (base) => new ElasticLoadBalancingClient(base),
      ),
      restApis: clients.provider('route53-apigateway', (base) => new APIGatewayClient(base)),
      httpApis: clients.provider('route53-apigatewayv2', (base) => new ApiGatewayV2Client(base)),
      cloudFront: clients.provider('route53-cloudfront', (base) => new CloudFrontClient(base)),
      kms: clients.provider('route53-kms', (base) => new KMSClient(base)),
      cloudWatch: clients.provider('route53-cloudwatch', (base) => new CloudWatchClient(base)),
    };
    const tags = createTagsService(context.route53);
    const hostedZones = createHostedZonesService(context.route53, tags);
    return {
      routes: createRoute53Routes(context, { hostedZones, tags }),
      countResources: hostedZones.countHostedZones,
    };
  },
};
