import { SSMClient } from '@aws-sdk/client-ssm';
import type { ServiceModule } from '../service-module.js';
import { createSsmRoutes } from './routes.js';
import { createSettingsService } from './settings-service.js';
import { createSsmService } from './ssm-service.js';

export const ssmModule: ServiceModule = {
  id: 'ssm',
  name: 'Parameter Store',
  resourceLabel: 'Parameters',
  create: ({ clients }) => {
    const getClient = clients.provider('ssm', (baseConfig) => new SSMClient(baseConfig));
    const service = createSsmService({ getClient });
    return {
      routes: createSsmRoutes(service, createSettingsService({ getClient })),
      countResources: service.countParameters,
    };
  },
};
