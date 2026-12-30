import { AmplifyClient } from '@aws-sdk/client-amplify';
import { APIGatewayClient } from '@aws-sdk/client-api-gateway';
import { CloudFrontClient } from '@aws-sdk/client-cloudfront';
import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import { FirehoseClient } from '@aws-sdk/client-firehose';
import { WAFV2Client } from '@aws-sdk/client-wafv2';
import type { ServiceModule } from '../service-module.js';
import { keepUnknownMembers } from './keep-unknown-members.js';
import { createWafRoutes } from './routes.js';

export const wafModule: ServiceModule = {
  id: 'waf',
  name: 'WAF & Shield',
  resourceLabel: 'Web ACLs',
  create: ({ clients, config }) => {
    const { routes, countWebAcls } = createWafRoutes({
      waf: clients.provider('waf', (baseConfig) => keepUnknownMembers(new WAFV2Client(baseConfig))),
      elbv2: clients.provider(
        'waf-elbv2',
        (baseConfig) => new ElasticLoadBalancingV2Client(baseConfig),
      ),
      apiGateway: clients.provider(
        'waf-apigateway',
        (baseConfig) => new APIGatewayClient(baseConfig),
      ),
      cognito: clients.provider(
        'waf-cognito',
        (baseConfig) => new CognitoIdentityProviderClient(baseConfig),
      ),
      amplify: clients.provider('waf-amplify', (baseConfig) => new AmplifyClient(baseConfig)),
      cloudFront: clients.provider(
        'waf-cloudfront',
        (baseConfig) => new CloudFrontClient(baseConfig),
      ),
      cloudwatch: clients.provider(
        'waf-cloudwatch',
        (baseConfig) => new CloudWatchClient(baseConfig),
      ),
      firehose: clients.provider('waf-firehose', (baseConfig) => new FirehoseClient(baseConfig)),
      region: config.region,
    });
    return { routes, countResources: countWebAcls };
  },
};
