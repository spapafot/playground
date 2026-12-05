import { IAMClient } from '@aws-sdk/client-iam';
import { KMSClient } from '@aws-sdk/client-kms';
import { PIClient } from '@aws-sdk/client-pi';
import { RDSClient } from '@aws-sdk/client-rds';
import { RDSDataClient } from '@aws-sdk/client-rds-data';
import { SecretsManagerClient } from '@aws-sdk/client-secrets-manager';
import { SNSClient } from '@aws-sdk/client-sns';
import type { ServiceModule } from '../service-module.js';
import type { RdsContext } from './rds-context.js';
import { createRdsRoutes } from './routes.js';
import { emulatorHostFrom } from './shared/endpoint.js';
import { countDbInstances } from './shared/shared-service.js';

// The IAM and SNS keys differ from those modules' own because the client factory refuses a
// second provider for a key. S3 uses the factory's own path-style client.
export const rdsModule: ServiceModule = {
  id: 'rds',
  name: 'Aurora and RDS',
  resourceLabel: 'DB instances',
  create: ({ clients, config }) => {
    const context: RdsContext = {
      rds: clients.provider('rds', (baseConfig) => new RDSClient(baseConfig)),
      rdsData: clients.provider('rds-data', (baseConfig) => new RDSDataClient(baseConfig)),
      secretsManager: clients.provider(
        'rds-secrets-manager',
        (baseConfig) => new SecretsManagerClient(baseConfig),
      ),
      pi: clients.provider('rds-pi', (baseConfig) => new PIClient(baseConfig)),
      iam: clients.provider('rds-iam', (baseConfig) => new IAMClient(baseConfig)),
      s3: clients.s3,
      kms: clients.provider('rds-kms', (baseConfig) => new KMSClient(baseConfig)),
      sns: clients.provider('rds-sns', (baseConfig) => new SNSClient(baseConfig)),
      emulatorHost: emulatorHostFrom(config.emulatorEndpoint),
    };
    return {
      routes: createRdsRoutes(context),
      countResources: () => countDbInstances(context),
    };
  },
};
