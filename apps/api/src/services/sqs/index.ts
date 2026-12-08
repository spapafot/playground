import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import type { ServiceModule } from '../service-module.js';
import { createSqsRoutes } from './routes.js';
import { createSqsService } from './sqs-service.js';

export const sqsModule: ServiceModule = {
  id: 'sqs',
  name: 'Simple Queue Service',
  resourceLabel: 'Queues',
  create: ({ clients }) => {
    // Own CloudWatch client under its own key: the Monitoring tab reads the queue metrics
    // without depending on the CloudWatch module
    const getCloudWatchClient = clients.provider(
      'sqs-cloudwatch',
      (baseConfig) => new CloudWatchClient(baseConfig),
    );
    const service = createSqsService(clients.sqs, getCloudWatchClient);
    return {
      routes: createSqsRoutes(service),
      countResources: service.countQueues,
    };
  },
};
