import { KMSClient } from '@aws-sdk/client-kms';
import { RDSClient } from '@aws-sdk/client-rds';
import { SecretsManagerClient } from '@aws-sdk/client-secrets-manager';
import type { ServiceModule } from '../service-module.js';
import { createLookupsService } from './lookups-service.js';
import { createSecretsManagerRoutes } from './routes.js';
import { createSecretsManagerService } from './secretsmanager-service.js';

export const secretsManagerModule: ServiceModule = {
  id: 'secretsmanager',
  name: 'Secrets Manager',
  resourceLabel: 'Secrets',
  create: ({ clients, config }) => {
    const service = createSecretsManagerService({
      getClient: clients.provider(
        'secretsmanager',
        (baseConfig) => new SecretsManagerClient(baseConfig),
      ),
    });
    // Own keys: the encryption key and database pickers read KMS and RDS without depending on
    // another module's clients
    const lookups = createLookupsService({
      getKmsClient: clients.provider(
        'secretsmanager-kms',
        (baseConfig) => new KMSClient(baseConfig),
      ),
      getRdsClient: clients.provider(
        'secretsmanager-rds',
        (baseConfig) => new RDSClient(baseConfig),
      ),
      emulatorHost: new URL(config.emulatorEndpoint).hostname,
    });
    return {
      routes: createSecretsManagerRoutes(service, lookups),
      countResources: service.countSecrets,
    };
  },
};
