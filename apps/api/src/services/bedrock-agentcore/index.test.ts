import {
  BedrockAgentCoreControlClient,
  ListAgentRuntimesCommand,
  ListHarnessesCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../../config.js';
import type { BaseClientConfig } from '../../emulator/client-factory.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { serviceModules } from '../index.js';
import type { ServiceContext } from '../service-module.js';
import { agentCoreModule } from './index.js';

const controlMock = mockClient(BedrockAgentCoreControlClient);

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
  controlMock.reset();
});

describe('agentCoreModule', () => {
  it('should register its clients under keys no other module uses', () => {
    // Arrange
    const config = loadConfig();
    const clients = new ClientFactory(config, new EmulatorConnection(config));

    // Act
    const createAll = () => serviceModules.map((module) => module.create({ clients, config }));

    // Assert
    expect(createAll).not.toThrow();
    const { context, providerKeys } = createStubContext();
    agentCoreModule.create(context);
    expect(providerKeys).toEqual([
      'bedrock-agentcore-control',
      'bedrock-agentcore',
      'bedrock-agentcore-iam',
      'bedrock-agentcore-ecr',
      'bedrock-agentcore-secrets',
    ]);
  });

  it('should count the agent runtimes and the harnesses across every page', async () => {
    // Arrange
    const runtime = {
      agentRuntimeArn: 'arn',
      agentRuntimeId: 'a',
      agentRuntimeName: 'a',
      agentRuntimeVersion: '1',
      description: '',
      lastUpdatedAt: new Date(),
      status: 'READY' as const,
    };
    controlMock
      .on(ListAgentRuntimesCommand)
      .resolvesOnce({ agentRuntimes: [runtime], nextToken: 'page-2' })
      .resolvesOnce({ agentRuntimes: [{ ...runtime, agentRuntimeId: 'b' }] });
    controlMock.on(ListHarnessesCommand).resolves({
      harnesses: [
        {
          harnessId: 'h',
          harnessName: 'h',
          arn: 'arn',
          status: 'READY',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    });
    const instance = agentCoreModule.create(createStubContext().context);

    // Act
    const count = await instance.countResources();

    // Assert
    expect(count).toBe(3);
  });
});
