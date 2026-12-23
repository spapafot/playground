import type { ServiceModule } from '../service-module.js';
import { createEventBridgeContext } from './create-context.js';
import { createEventBridgeRoutes } from './routes.js';
import { countAllRules } from './rules/rule-service.js';

export const eventbridgeModule: ServiceModule = {
  id: 'eventbridge',
  name: 'Amazon EventBridge',
  resourceLabel: 'Rules',
  create: (serviceContext) => {
    const context = createEventBridgeContext(serviceContext, 'eventbridge');
    return {
      routes: createEventBridgeRoutes(context),
      countResources: () => countAllRules(context),
    };
  },
};
