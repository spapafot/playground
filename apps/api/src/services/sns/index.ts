import { SNSClient } from '@aws-sdk/client-sns';
import type { ServiceModule } from '../service-module.js';
import { createSnsRoutes } from './routes.js';
import { createSnsService } from './sns-service.js';

export const snsModule: ServiceModule = {
  id: 'sns',
  name: 'Simple Notification Service',
  resourceLabel: 'Topics',
  create: ({ clients }) => {
    const getClient = clients.provider('sns', (baseConfig) => new SNSClient(baseConfig));
    const service = createSnsService(getClient, clients.sqs);
    return { routes: createSnsRoutes(service), countResources: service.countTopics };
  },
};
