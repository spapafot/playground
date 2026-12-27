import type { ServiceModule } from '../service-module.js';
import { createBedrockContext } from './bedrock-context.js';
import { createBedrockRoutes } from './routes.js';
import { countKnowledgeBases } from './shared/shared-service.js';

export const bedrockModule: ServiceModule = {
  id: 'bedrock',
  name: 'Amazon Bedrock',
  resourceLabel: 'Knowledge bases',
  create: ({ clients }) => {
    const context = createBedrockContext(clients);
    return {
      routes: createBedrockRoutes(context),
      countResources: () => countKnowledgeBases(context),
    };
  },
};
