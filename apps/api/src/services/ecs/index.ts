import { EC2Client } from '@aws-sdk/client-ec2';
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
      // Own key: the network settings read subnets and security groups without the EC2 module
      ec2: clients.provider('ecs-ec2', (baseConfig) => new EC2Client(baseConfig)),
      region: config.region,
    };
    return { routes: createEcsRoutes(context), countResources: () => countClusters(context) };
  },
};
