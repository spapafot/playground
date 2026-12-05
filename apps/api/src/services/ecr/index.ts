import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { ECRClient } from '@aws-sdk/client-ecr';
import type { ServiceModule } from '../service-module.js';
import { createEcrService } from './ecr-service.js';
import { createEcrRoutes } from './routes.js';

export const ecrModule: ServiceModule = {
  id: 'ecr',
  name: 'Elastic Container Registry',
  resourceLabel: 'Repositories',
  create: ({ clients, config }) => {
    const getClient = clients.provider('ecr', (baseConfig) => new ECRClient(baseConfig));
    // Own key: the pull counts graph reads CloudWatch without depending on its module
    const getCloudWatchClient = clients.provider(
      'ecr-cloudwatch',
      (baseConfig) => new CloudWatchClient(baseConfig),
    );
    const service = createEcrService({
      getClient,
      getCloudWatchClient,
      emulatorEndpoint: config.emulatorEndpoint,
      region: config.region,
      emulatorSessionDirectory: config.emulatorSessionDirectory,
    });
    return { routes: createEcrRoutes(service), countResources: service.countRepositories };
  },
};
