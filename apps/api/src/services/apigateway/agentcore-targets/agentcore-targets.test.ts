import {
  BedrockAgentCoreControlClient,
  CreateGatewayTargetCommand,
  GetGatewayTargetCommand,
  ListGatewaysCommand,
  ListGatewayTargetsCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { mockClient } from 'aws-sdk-client-mock';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApigatewayContext } from '../apigateway-test-context.js';
import { createAgentCoreTargetsService } from './agentcore-targets-service.js';
import { createAgentCoreTargetRoutes } from './routes.js';

const agentCoreMock = mockClient(BedrockAgentCoreControlClient);
const routes = new Hono().route(
  '/agentcore-targets',
  createAgentCoreTargetRoutes(createAgentCoreTargetsService(createTestApigatewayContext())),
);
const API_GATEWAY_CONFIGURATION = {
  mcp: {
    apiGateway: {
      restApiId: 'r1',
      stage: 'dev',
      apiGatewayToolConfiguration: { toolFilters: [{ filterPath: '/pets', methods: ['GET'] }] },
    },
  },
} as const;
const NEW_TARGET = {
  gatewayId: 'gw-1',
  name: 'pets-tools',
  restApiId: 'r1',
  stage: 'dev',
  toolFilters: [{ path: '/pets', methods: ['GET'] }],
};

function post(body: unknown): Promise<Response> {
  return Promise.resolve(
    routes.request('/agentcore-targets', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  agentCoreMock.reset();
  agentCoreMock
    .on(ListGatewaysCommand)
    .resolves({ items: [{ gatewayId: 'gw-1', name: 'tools', status: 'READY' }] as never });
});

describe('AgentCore targets', () => {
  it('should list only the targets backed by a REST API stage', async () => {
    // Arrange
    agentCoreMock.on(ListGatewayTargetsCommand).resolves({
      items: [
        { targetId: 't1', name: 'pets-tools', targetType: 'API_GATEWAY' },
        { targetId: 't2', name: 'lambda-tools', targetType: 'LAMBDA' },
      ] as never,
    });
    agentCoreMock.on(GetGatewayTargetCommand).resolves({
      targetId: 't1',
      name: 'pets-tools',
      status: 'READY',
      targetConfiguration: API_GATEWAY_CONFIGURATION,
    } as never);

    // Act
    const response = await routes.request('/agentcore-targets');

    // Assert
    expect(await response.json()).toEqual({
      targets: [
        {
          gatewayId: 'gw-1',
          gatewayName: 'tools',
          targetId: 't1',
          name: 'pets-tools',
          description: null,
          status: 'READY',
          statusReasons: [],
          restApiId: 'r1',
          stage: 'dev',
          toolFilters: [{ path: '/pets', methods: ['GET'] }],
        },
      ],
    });
    expect(agentCoreMock.commandCalls(GetGatewayTargetCommand)).toHaveLength(1);
  });

  it('should create a target that calls the stage with the gateway role', async () => {
    // Arrange
    agentCoreMock.on(CreateGatewayTargetCommand).resolves({
      targetId: 't1',
      name: 'pets-tools',
      status: 'CREATING',
      targetConfiguration: API_GATEWAY_CONFIGURATION,
    } as never);

    // Act
    const response = await post(NEW_TARGET);

    // Assert
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      target: { gatewayName: 'tools', targetId: 't1', status: 'CREATING' },
    });
    expect(agentCoreMock.commandCalls(CreateGatewayTargetCommand)[0]?.args[0].input).toEqual({
      gatewayIdentifier: 'gw-1',
      name: 'pets-tools',
      description: undefined,
      targetConfiguration: API_GATEWAY_CONFIGURATION,
      credentialProviderConfigurations: [{ credentialProviderType: 'GATEWAY_IAM_ROLE' }],
    });
  });

  it.each([
    [{ name: 'pets tools' }, 'Target names use letters, numbers and single hyphens'],
    [{ toolFilters: [{ path: 'pets', methods: ['GET'] }] }, 'A tool filter path starts with /'],
    [{ toolFilters: [{ path: '/pets', methods: [] }] }, 'Choose at least one method'],
  ])('should refuse %o', async (change, message) => {
    // Act
    const response = await post({ ...NEW_TARGET, ...change });

    // Assert
    expect(response.status).toBe(400);
    expect(await response.text()).toContain(message);
    expect(agentCoreMock.commandCalls(CreateGatewayTargetCommand)).toHaveLength(0);
  });
});
