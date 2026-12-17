import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { EventBridgeClient } from '@aws-sdk/client-eventbridge';
import { IAMClient } from '@aws-sdk/client-iam';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { PipesClient } from '@aws-sdk/client-pipes';
import { SchedulerClient } from '@aws-sdk/client-scheduler';
import { SNSClient } from '@aws-sdk/client-sns';
import type { ServiceModule } from '../service-module.js';
import { createSnsRoutes } from './routes.js';
import type { SnsContext } from './sns-context.js';
import { createSnsService } from './sns-service.js';

export const snsModule: ServiceModule = {
  id: 'sns',
  name: 'Simple Notification Service',
  resourceLabel: 'Topics',
  create: ({ clients }) => {
    const getClient = clients.provider('sns', (baseConfig) => new SNSClient(baseConfig));
    // The other modules own their service's key; keys of their own keep the clients apart
    const getLambdaClient = clients.provider(
      'sns-lambda',
      (baseConfig) => new LambdaClient(baseConfig),
    );
    const service = createSnsService(getClient, clients.sqs, getLambdaClient);
    const context: SnsContext = {
      sns: getClient,
      iam: clients.provider('sns-iam', (baseConfig) => new IAMClient(baseConfig)),
      cloudwatch: clients.provider(
        'sns-cloudwatch',
        (baseConfig) => new CloudWatchClient(baseConfig),
      ),
      eventbridge: clients.provider(
        'sns-eventbridge',
        (baseConfig) => new EventBridgeClient(baseConfig),
      ),
      pipes: clients.provider('sns-pipes', (baseConfig) => new PipesClient(baseConfig)),
      scheduler: clients.provider('sns-scheduler', (baseConfig) => new SchedulerClient(baseConfig)),
      s3: clients.s3,
    };
    return { routes: createSnsRoutes(service, context), countResources: service.countTopics };
  },
};
