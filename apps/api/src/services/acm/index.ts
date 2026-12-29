import { ACMClient } from '@aws-sdk/client-acm';
import { GetCallerIdentityCommand } from '@aws-sdk/client-sts';
import type { ServiceModule } from '../service-module.js';
import { createAcmService } from './acm-service.js';
import { createAcmRoutes } from './routes.js';

export const acmModule: ServiceModule = {
  id: 'acm',
  name: 'Certificate Manager',
  resourceLabel: 'Certificates',
  create: ({ clients, config }) => {
    const service = createAcmService({
      getClient: clients.provider('acm', (baseConfig) => new ACMClient(baseConfig)),
      getAccountId: async () =>
        (await clients.sts().send(new GetCallerIdentityCommand({}))).Account ?? '',
      region: config.region,
    });
    return {
      routes: createAcmRoutes(service),
      countResources: service.countCertificates,
    };
  },
};
