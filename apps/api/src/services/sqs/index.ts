import type { ServiceModule } from '../service-module.js';
import { createSqsRoutes } from './routes.js';
import { createSqsService } from './sqs-service.js';

export const sqsModule: ServiceModule = {
  id: 'sqs',
  name: 'Simple Queue Service',
  resourceLabel: 'Queues',
  create: ({ clients }) => {
    const service = createSqsService(clients.sqs);
    return {
      routes: createSqsRoutes(service),
      countResources: service.countQueues,
    };
  },
};
