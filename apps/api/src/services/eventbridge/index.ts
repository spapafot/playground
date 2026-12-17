import { EventBridgeClient } from '@aws-sdk/client-eventbridge';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { SNSClient } from '@aws-sdk/client-sns';
import { GetCallerIdentityCommand } from '@aws-sdk/client-sts';
import type { ServiceModule } from '../service-module.js';
import type { EventBridgeContext } from './eventbridge-context.js';
import { createEventBridgeRoutes } from './routes.js';
import { countAllRules } from './rules/rule-service.js';

export const eventbridgeModule: ServiceModule = {
  id: 'eventbridge',
  name: 'Amazon EventBridge',
  resourceLabel: 'Rules',
  create: ({ clients, config }) => {
    const context: EventBridgeContext = {
      eventbridge: clients.provider(
        'eventbridge',
        (baseConfig) => new EventBridgeClient(baseConfig),
      ),
      sqs: clients.sqs,
      // The SNS module owns the "sns" key; a key of its own keeps the two clients apart
      sns: clients.provider('eventbridge-sns', (baseConfig) => new SNSClient(baseConfig)),
      lambda: clients.provider('eventbridge-lambda', (baseConfig) => new LambdaClient(baseConfig)),
      getAccountId: async () => {
        const identity = await clients.sts().send(new GetCallerIdentityCommand({}));
        return identity.Account ?? '';
      },
      region: config.region,
    };
    return {
      routes: createEventBridgeRoutes(context),
      countResources: () => countAllRules(context),
    };
  },
};
