import { ListKnowledgeBasesCommand, BedrockAgentClient } from '@aws-sdk/client-bedrock-agent';
import {
  BedrockClient,
  ListFoundationModelsCommand,
  ListInferenceProfilesCommand,
} from '@aws-sdk/client-bedrock';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../../config.js';
import type { BaseClientConfig } from '../../emulator/client-factory.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { serviceModules } from '../index.js';
import type { ServiceContext } from '../service-module.js';
import { bedrockModule } from './index.js';

const agentMock = mockClient(BedrockAgentClient);
const bedrockMock = mockClient(BedrockClient);

/** A factory whose clients need no emulator session; aws-sdk-client-mock answers instead. */
function createStubContext(): { context: ServiceContext; providerKeys: string[] } {
  const providerKeys: string[] = [];
  const stubConfig = {
    region: 'us-east-1',
    credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
  } as BaseClientConfig;
  const clients = {
    provider: <Client>(key: string, create: (baseConfig: BaseClientConfig) => Client) => {
      providerKeys.push(key);
      const client = create(stubConfig);
      return () => client;
    },
    s3: () => undefined,
  };
  return {
    context: { clients: clients as unknown as ClientFactory, config: loadConfig() },
    providerKeys,
  };
}

beforeEach(() => {
  agentMock.reset();
  bedrockMock.reset();
});

describe('bedrockModule', () => {
  it('should register its clients under keys no other module uses', () => {
    // Arrange
    const config = loadConfig();
    const clients = new ClientFactory(config, new EmulatorConnection(config));

    // Act
    const createAll = () => serviceModules.map((module) => module.create({ clients, config }));

    // Assert
    expect(createAll).not.toThrow();
    const { context, providerKeys } = createStubContext();
    bedrockModule.create(context);
    expect(providerKeys).toEqual([
      'bedrock',
      'bedrock-runtime',
      'bedrock-agent',
      'bedrock-agent-runtime',
      'bedrock-data-automation',
      'bedrock-iam',
      'bedrock-s3vectors',
      'bedrock-logs',
    ]);
  });

  it('should count the knowledge bases across every page', async () => {
    // Arrange
    agentMock
      .on(ListKnowledgeBasesCommand)
      .resolvesOnce({
        knowledgeBaseSummaries: [
          { knowledgeBaseId: 'a', name: 'a', status: 'ACTIVE', updatedAt: new Date() },
        ],
        nextToken: 'page-2',
      })
      .resolvesOnce({
        knowledgeBaseSummaries: [
          { knowledgeBaseId: 'b', name: 'b', status: 'ACTIVE', updatedAt: new Date() },
        ],
      });
    const instance = bedrockModule.create(createStubContext().context);

    // Act
    const count = await instance.countResources();

    // Assert
    expect(count).toBe(2);
  });

  it('should mount the shared routes at the module root', async () => {
    // Arrange
    bedrockMock.on(ListFoundationModelsCommand).resolves({ modelSummaries: [] });
    bedrockMock.on(ListInferenceProfilesCommand).resolves({ inferenceProfileSummaries: [] });
    const instance = bedrockModule.create(createStubContext().context);

    // Act
    const response = await instance.routes.request('/model-options');

    // Assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ models: [], inferenceProfiles: [] });
  });
});
