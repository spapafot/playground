import { IAMClient } from '@aws-sdk/client-iam';
import type { ServiceModule } from '../service-module.js';
import { createIamService } from './iam-service.js';
import { createIamRoutes } from './routes.js';

export const iamModule: ServiceModule = {
  id: 'iam',
  name: 'Identity and Access Management',
  resourceLabel: 'Roles',
  create: ({ clients }) => {
    const getClient = clients.provider('iam', (baseConfig) => new IAMClient(baseConfig));
    const service = createIamService(getClient);
    return { routes: createIamRoutes(service), countResources: service.countRoles };
  },
};
