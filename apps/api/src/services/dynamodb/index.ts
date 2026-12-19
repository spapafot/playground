import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { KMSClient } from '@aws-sdk/client-kms';
import type { ServiceModule } from '../service-module.js';
import type { DynamodbContext } from './dynamodb-context.js';
import { createDynamodbRoutes } from './routes.js';
import { createTablesService } from './tables/tables-service.js';

export const dynamodbModule: ServiceModule = {
  id: 'dynamodb',
  name: 'DynamoDB',
  resourceLabel: 'Tables',
  create: ({ clients }) => {
    const context: DynamodbContext = {
      dynamodb: clients.provider(
        'dynamodb',
        (baseConfig) =>
          new DynamoDBClient({
            ...baseConfig,
            // Account-based endpoints only exist on real AWS; every call must stay on the emulator
            accountIdEndpointMode: 'disabled',
          }),
      ),
      kms: clients.provider('dynamodb-kms', (baseConfig) => new KMSClient(baseConfig)),
      s3: clients.s3,
    };
    return {
      routes: createDynamodbRoutes(context),
      countResources: createTablesService(context).countTables,
    };
  },
};
