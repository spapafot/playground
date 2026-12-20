import { KMSClient } from '@aws-sdk/client-kms';
import type { ServiceModule } from '../service-module.js';
import { createGrantsService } from './grants/grants-service.js';
import { createGrantsRoutes } from './grants/routes.js';
import { createKeyMaterialService } from './key-material/key-material-service.js';
import { createKeyMaterialRoutes } from './key-material/routes.js';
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
    // Each area defines its full paths under /keys/:keyId, so all are mounted at the root
    const routes = createKmsRoutes(service)
      .route('/', createGrantsRoutes(createGrantsService({ getClient })))
      .route('/', createKeyMaterialRoutes(createKeyMaterialService({ getClient })));
    return { routes, countResources: service.countCustomerManagedKeys };
  },
};
