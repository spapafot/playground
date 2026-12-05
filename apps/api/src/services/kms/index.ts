import { KMSClient } from '@aws-sdk/client-kms';
import type { ServiceModule } from '../service-module.js';
import { createKmsService } from './kms-service.js';
import { createKmsRoutes } from './routes.js';

export const kmsModule: ServiceModule = {
  id: 'kms',
  name: 'Key Management Service',
  resourceLabel: 'Customer managed keys',
  create: ({ clients }) => {
    // RDS and Secrets Manager hold their own KMS client keys for their key pickers
    const getClient = clients.provider('kms', (baseConfig) => new KMSClient(baseConfig));
    const service = createKmsService({ getClient });
    return {
      routes: createKmsRoutes(service),
      countResources: service.countCustomerManagedKeys,
    };
  },
};
