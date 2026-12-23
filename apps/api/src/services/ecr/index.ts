import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { ECRClient } from '@aws-sdk/client-ecr';
import type { ServiceModule } from '../service-module.js';
import { createTemplatesRoutes } from './creation-templates/routes.js';
import { createTemplatesService } from './creation-templates/templates-service.js';
import { createEcrService } from './ecr-service.js';
import { createLifecycleService } from './lifecycle/lifecycle-service.js';
import { createLifecycleRoutes } from './lifecycle/routes.js';
import { createCacheRulesService } from './pull-through-cache/cache-rules-service.js';
import { createCacheRulesRoutes } from './pull-through-cache/routes.js';
import { createRegistrySettingsService } from './registry-settings/registry-settings-service.js';
import { createRegistrySettingsRoutes } from './registry-settings/routes.js';
import { createEcrRoutes } from './routes.js';
import { createScanningRoutes } from './scanning/routes.js';
import { createScanningService } from './scanning/scanning-service.js';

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
    const routes = createEcrRoutes(service)
      .route('/', createLifecycleRoutes(createLifecycleService(getClient)))
      .route('/', createScanningRoutes(createScanningService(getClient)))
      .route('/', createRegistrySettingsRoutes(createRegistrySettingsService(getClient)))
      .route('/', createCacheRulesRoutes(createCacheRulesService(getClient)))
      .route('/', createTemplatesRoutes(createTemplatesService(getClient)));
    return { routes, countResources: service.countRepositories };
  },
};
