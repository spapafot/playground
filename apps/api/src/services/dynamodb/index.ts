import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import type { ServiceModule } from '../service-module.js';
import { createDynamodbService } from './dynamodb-service.js';
import { createDynamodbRoutes } from './routes.js';

export const dynamodbModule: ServiceModule = {
  id: 'dynamodb',
  name: 'DynamoDB',
  resourceLabel: 'Tables',
  create: ({ clients }) => {
    const getClient = clients.provider(
      'dynamodb',
      (baseConfig) =>
        new DynamoDBClient({
          ...baseConfig,
          // Account-based endpoints only exist on real AWS; every call must stay on the emulator
          accountIdEndpointMode: 'disabled',
        }),
    );
    const service = createDynamodbService(getClient);

    return { routes: createDynamodbRoutes(service), countResources: service.countTables };
  },
};
