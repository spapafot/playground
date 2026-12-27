import { ECRClient } from '@aws-sdk/client-ecr';
import { IAMClient } from '@aws-sdk/client-iam';
import { SecretsManagerClient } from '@aws-sdk/client-secrets-manager';
import type { ServiceModule } from '../service-module.js';
import { createAgentCoreControlClient, createAgentCoreDataClient } from './agentcore-clients.js';
import type { AgentCoreContext } from './agentcore-context.js';
import { createAgentCoreRoutes } from './routes.js';
import { countAgents } from './shared/shared-service.js';

// IAM, ECR and Secrets Manager use their own keys because the client factory refuses a second provider for a
// key. S3 uses the factory's own path-style client.
export const agentCoreModule: ServiceModule = {
  id: 'bedrock-agentcore',
  name: 'Amazon Bedrock AgentCore',
  resourceLabel: 'Agents',
  create: ({ clients }) => {
    const context: AgentCoreContext = {
      control: clients.provider('bedrock-agentcore-control', createAgentCoreControlClient),
      data: clients.provider('bedrock-agentcore', createAgentCoreDataClient),
      iam: clients.provider('bedrock-agentcore-iam', (baseConfig) => new IAMClient(baseConfig)),
      ecr: clients.provider('bedrock-agentcore-ecr', (baseConfig) => new ECRClient(baseConfig)),
      s3: clients.s3,
      secrets: clients.provider(
        'bedrock-agentcore-secrets',
        (baseConfig) => new SecretsManagerClient(baseConfig),
      ),
    };
    return {
      routes: createAgentCoreRoutes(context),
      countResources: () => countAgents(context),
    };
  },
};
