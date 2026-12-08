import { LambdaClient } from '@aws-sdk/client-lambda';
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
    // The Lambda module owns the "lambda" key; a key of its own keeps the two clients apart
    const getLambdaClient = clients.provider(
      'sns-lambda',
      (baseConfig) => new LambdaClient(baseConfig),
    );
    const service = createSnsService(getClient, clients.sqs, getLambdaClient);
    return { routes: createSnsRoutes(service), countResources: service.countTopics };
  },
};
