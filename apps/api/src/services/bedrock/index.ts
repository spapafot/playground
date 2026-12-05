import { BedrockAgentClient } from '@aws-sdk/client-bedrock-agent';
import { BedrockAgentRuntimeClient } from '@aws-sdk/client-bedrock-agent-runtime';
import { BedrockDataAutomationClient } from '@aws-sdk/client-bedrock-data-automation';
import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { IAMClient } from '@aws-sdk/client-iam';
import type { ServiceModule } from '../service-module.js';
import { createBedrockClient } from './bedrock-client.js';
import type { BedrockContext } from './bedrock-context.js';
import { createBedrockRoutes } from './routes.js';
import { countKnowledgeBases } from './shared/shared-service.js';

// The IAM key differs from the IAM module's "iam" because the client factory refuses a second
// provider for a key. S3 uses the factory's own path-style client.
export const bedrockModule: ServiceModule = {
  id: 'bedrock',
  name: 'Amazon Bedrock',
  resourceLabel: 'Knowledge bases',
  create: ({ clients }) => {
    const context: BedrockContext = {
      bedrock: clients.provider('bedrock', createBedrockClient),
      runtime: clients.provider(
        'bedrock-runtime',
        (baseConfig) => new BedrockRuntimeClient(baseConfig),
      ),
      agent: clients.provider('bedrock-agent', (baseConfig) => new BedrockAgentClient(baseConfig)),
      agentRuntime: clients.provider(
        'bedrock-agent-runtime',
        (baseConfig) => new BedrockAgentRuntimeClient(baseConfig),
      ),
      dataAutomation: clients.provider(
        'bedrock-data-automation',
        (baseConfig) => new BedrockDataAutomationClient(baseConfig),
      ),
      iam: clients.provider('bedrock-iam', (baseConfig) => new IAMClient(baseConfig)),
      s3: clients.s3,
      logs: clients.provider('bedrock-logs', (baseConfig) => new CloudWatchLogsClient(baseConfig)),
    };
    return {
      routes: createBedrockRoutes(context),
      countResources: () => countKnowledgeBases(context),
    };
  },
};
