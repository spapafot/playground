import { ACMClient } from '@aws-sdk/client-acm';
import { ApplicationAutoScalingClient } from '@aws-sdk/client-application-auto-scaling';
import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { EC2Client } from '@aws-sdk/client-ec2';
import { ECSClient } from '@aws-sdk/client-ecs';
import { ElasticLoadBalancingClient } from '@aws-sdk/client-elastic-load-balancing';
import { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { ServiceDiscoveryClient } from '@aws-sdk/client-servicediscovery';
import { WAFV2Client } from '@aws-sdk/client-wafv2';
import { createEventBridgeContext } from '../eventbridge/create-context.js';
import type { ServiceModule } from '../service-module.js';
import { countClusters } from './clusters/clusters-service.js';
import type { EcsContext } from './ecs-context.js';
import { createEcsRoutes } from './routes.js';

export const ecsModule: ServiceModule = {
  id: 'ecs',
  name: 'Elastic Container Service',
  resourceLabel: 'Clusters',
  create: (serviceContext) => {
    const { clients, config } = serviceContext;
    const context: EcsContext = {
      ecs: clients.provider('ecs', (baseConfig) => new ECSClient(baseConfig)),
      logs: clients.provider('ecs-logs', (baseConfig) => new CloudWatchLogsClient(baseConfig)),
      cloudWatch: clients.provider(
        'ecs-cloudwatch',
        (baseConfig) => new CloudWatchClient(baseConfig),
      ),
      applicationAutoScaling: clients.provider(
        'ecs-auto-scaling',
        (baseConfig) => new ApplicationAutoScalingClient(baseConfig),
      ),
      ec2: clients.provider('ecs-ec2', (baseConfig) => new EC2Client(baseConfig)),
      elbv2: clients.provider(
        'ecs-elbv2',
        (baseConfig) => new ElasticLoadBalancingV2Client(baseConfig),
      ),
      elb: clients.provider('ecs-elb', (baseConfig) => new ElasticLoadBalancingClient(baseConfig)),
      acm: clients.provider('ecs-acm', (baseConfig) => new ACMClient(baseConfig)),
      lambda: clients.provider('ecs-lambda', (baseConfig) => new LambdaClient(baseConfig)),
      wafv2: clients.provider('ecs-wafv2', (baseConfig) => new WAFV2Client(baseConfig)),
      apiHost: config.apiHost,
      cloudMap: clients.provider(
        'ecs-cloud-map',
        (baseConfig) => new ServiceDiscoveryClient(baseConfig),
      ),
      sts: clients.sts,
      eventBridge: createEventBridgeContext(serviceContext, 'ecs-eventbridge'),
      region: config.region,
    };
    return { routes: createEcsRoutes(context), countResources: () => countClusters(context) };
  },
};
