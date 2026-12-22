import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { ECSClient } from '@aws-sdk/client-ecs';
import type { ServiceModule } from '../service-module.js';
import { countClusters } from './clusters/clusters-service.js';
import type { EcsContext } from './ecs-context.js';
import { createEcsRoutes } from './routes.js';

export const ecsModule: ServiceModule = {
  id: 'ecs',
  name: 'Elastic Container Service',
  resourceLabel: 'Clusters',
  create: ({ clients, config }) => {
    const context: EcsContext = {
      ecs: clients.provider('ecs', (baseConfig) => new ECSClient(baseConfig)),
      logs: clients.provider('ecs-logs', (baseConfig) => new CloudWatchLogsClient(baseConfig)),
      cloudWatch: clients.provider(
        'ecs-cloudwatch',
        (baseConfig) => new CloudWatchClient(baseConfig),
      ),
      sts: clients.sts,
      region: config.region,
    };
    return { routes: createEcsRoutes(context), countResources: () => countClusters(context) };
  },
};
