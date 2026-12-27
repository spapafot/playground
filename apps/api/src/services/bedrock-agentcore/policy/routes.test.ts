import {
  BedrockAgentCoreControlClient,
  CreatePolicyCommand,
  CreatePolicyEngineCommand,
  DeletePolicyEngineCommand,
  GetGatewayCommand,
  GetPolicyCommand,
  GetPolicyEngineCommand,
  ListGatewaysCommand,
  ListPoliciesCommand,
  ListPolicyEnginesCommand,
  type Policy,
  type PolicyEngine,
  UpdatePolicyCommand,
  UpdatePolicyEngineCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestAgentCoreContext, withApiErrors } from '../agentcore-test-context.js';
import { createPolicyRoutes } from './routes.js';

const controlMock = mockClient(BedrockAgentCoreControlClient);
const routes = withApiErrors(createPolicyRoutes(createTestAgentCoreContext()));

const ENGINES = '/policy-engines';
const ENGINE_ID = 'lc_shop-abcdefghij';
const ENGINE_ARN = `arn:aws:bedrock-agentcore:us-east-1:000000000000:policy-engine/${ENGINE_ID}`;
const POLICY_ID = 'lc_refunds-abcdefghij';
const POLICY = `${ENGINES}/${ENGINE_ID}/policies/${POLICY_ID}`;
const STATEMENT = 'permit(principal, action, resource is AgentCore::Gateway);';
const CREATED_AT = new Date('2026-12-20T10:00:00Z');
const UPDATED_AT = new Date('2026-12-21T10:00:00Z');
const loaded = { updatedAt: UPDATED_AT.toISOString() };
const outdated = { updatedAt: CREATED_AT.toISOString() };

const ENGINE: PolicyEngine = {
  policyEngineId: ENGINE_ID,
  policyEngineArn: ENGINE_ARN,
  name: 'lc_shop',
  description: 'The shop',
  status: 'ACTIVE',
  statusReasons: [],
  createdAt: CREATED_AT,
  updatedAt: UPDATED_AT,
};
const STORED_POLICY: Policy = {
  policyId: POLICY_ID,
  policyArn: `${ENGINE_ARN}/policy/${POLICY_ID}`,
  policyEngineId: ENGINE_ID,
  name: 'lc_refunds',
  description: 'Small refunds',
  status: 'ACTIVE',
  statusReasons: [],
  enforcementMode: 'ACTIVE',
  definition: { cedar: { statement: STATEMENT } },
  createdAt: CREATED_AT,
  updatedAt: UPDATED_AT,
};
const POLICY_DTO = {
  id: POLICY_ID,
  arn: STORED_POLICY.policyArn,
  name: 'lc_refunds',
  policyEngineId: ENGINE_ID,
  description: 'Small refunds',
  status: 'ACTIVE',
  statusReasons: [],
  enforcementMode: 'ACTIVE',
  statement: STATEMENT,
  createdAt: CREATED_AT.toISOString(),
  updatedAt: UPDATED_AT.toISOString(),
};

beforeEach(() => controlMock.reset());

describe('policy engine routes', () => {
  it('should list the policy engines of every page', async () => {
    // Arrange
    const second = { ...ENGINE, policyEngineId: 'lc_two-abcdefghij', description: undefined };
    controlMock
      .on(ListPolicyEnginesCommand)
      .resolvesOnce({ policyEngines: [ENGINE], nextToken: 'next' })
      .resolvesOnce({ policyEngines: [second] });

    // Act
    const { status, body } = await callRoute(routes, ENGINES);

    // Assert
    expect(status).toBe(200);
    expect(body).toMatchObject({
      policyEngines: [
        { id: ENGINE_ID, arn: ENGINE_ARN, description: 'The shop', status: 'ACTIVE' },
        { id: 'lc_two-abcdefghij', description: null },
      ],
    });
  });

  it('should create a policy engine with its tags', async () => {
    controlMock.on(CreatePolicyEngineCommand).resolves({ ...ENGINE, status: 'CREATING' });
    const input = { name: 'lc_shop', description: 'The shop', tags: { team: 'shop' } };
    const { status, body } = await callRoute(routes, ENGINES, 'POST', input);
    expect(status).toBe(201);
    expect(body).toMatchObject({ policyEngine: { id: ENGINE_ID, status: 'CREATING' } });
    expect(controlMock.commandCalls(CreatePolicyEngineCommand)[0]?.args[0].input).toEqual(input);
  });

  it.each([
    { name: 'has-hyphen' },
    { name: '1st' },
    { name: 'a'.repeat(49) },
    { name: 'ok', description: '' },
  ])('should refuse the policy engine $name', async (input) => {
    expect((await callRoute(routes, ENGINES, 'POST', input)).status).toBe(400);
    expect(controlMock.commandCalls(CreatePolicyEngineCommand)).toHaveLength(0);
  });

  it('should save a new description, and refuse one from an old page', async () => {
    // Arrange
    controlMock.on(GetPolicyEngineCommand).resolves(ENGINE);
    controlMock.on(UpdatePolicyEngineCommand).resolves({ ...ENGINE, description: 'New' });
    const path = `${ENGINES}/${ENGINE_ID}`;

    // Act
    const saved = await callRoute(routes, path, 'PATCH', {
      description: 'New',
      loaded: { description: 'The shop' },
    });
    const refused = await callRoute(routes, path, 'PATCH', {
      description: 'New',
      loaded: { description: 'The old shop' },
    });

    // Assert
    expect(saved.body).toMatchObject({ policyEngine: { description: 'New' } });
    expect(refused).toMatchObject({ status: 409, body: { error: { code: 'ChangedSinceOpened' } } });
    const calls = controlMock.commandCalls(UpdatePolicyEngineCommand);
    expect(calls.map(({ args }) => args[0].input)).toEqual([
      { policyEngineId: ENGINE_ID, description: { optionalValue: 'New' } },
    ]);
  });

  it('should answer 409 for a policy engine that still has policies', async () => {
    controlMock.on(DeletePolicyEngineCommand).rejects(
      Object.assign(new Error('The policy engine has policies'), {
        name: 'ConflictException',
        $metadata: { httpStatusCode: 409 },
      }),
    );
    expect((await callRoute(routes, `${ENGINES}/${ENGINE_ID}`, 'DELETE')).status).toBe(409);
  });

  it('should list only the gateways that name the policy engine', async () => {
    // Arrange
    const gateway = (gatewayId: string, arn?: string) => ({
      gatewayId,
      gatewayArn: `arn:aws:bedrock-agentcore:us-east-1:000000000000:gateway/${gatewayId}`,
      name: gatewayId,
      status: 'READY' as const,
      authorizerType: 'AWS_IAM' as const,
      createdAt: CREATED_AT,
      updatedAt: UPDATED_AT,
      policyEngineConfiguration: arn ? { arn, mode: 'LOG_ONLY' as const } : undefined,
    });
    const gateways = [gateway('one', ENGINE_ARN), gateway('two', `${ENGINE_ARN}x`), gateway('no')];
    controlMock.on(GetPolicyEngineCommand).resolves(ENGINE);
    controlMock.on(ListGatewaysCommand).resolves({ items: gateways });
    for (const item of gateways) {
      controlMock.on(GetGatewayCommand, { gatewayIdentifier: item.gatewayId }).resolves(item);
    }

    // Act
    const { body } = await callRoute(routes, `${ENGINES}/${ENGINE_ID}/gateways`);

    // Assert
    expect(body).toEqual({
      gateways: [{ id: 'one', name: 'one', status: 'READY', mode: 'LOG_ONLY' }],
    });
  });
});

describe('policy routes', () => {
  it('should list the policies of an engine and read one', async () => {
    controlMock
      .on(ListPoliciesCommand, { policyEngineId: ENGINE_ID })
      .resolves({ policies: [STORED_POLICY] });
    controlMock
      .on(GetPolicyCommand, { policyEngineId: ENGINE_ID, policyId: POLICY_ID })
      .resolves(STORED_POLICY);
    expect((await callRoute(routes, `${ENGINES}/${ENGINE_ID}/policies`)).body).toEqual({
      policies: [POLICY_DTO],
    });
    expect((await callRoute(routes, POLICY)).body).toEqual({ policy: POLICY_DTO });
  });

  it('should create a Cedar policy', async () => {
    // Arrange
    controlMock.on(CreatePolicyCommand).resolves(STORED_POLICY);
    const input = { name: 'lc_refunds', enforcementMode: 'LOG_ONLY', statement: STATEMENT };

    // Act
    const { status } = await callRoute(routes, `${ENGINES}/${ENGINE_ID}/policies`, 'POST', input);

    // Assert
    expect(status).toBe(201);
    expect(controlMock.commandCalls(CreatePolicyCommand)[0]?.args[0].input).toEqual({
      policyEngineId: ENGINE_ID,
      name: 'lc_refunds',
      enforcementMode: 'LOG_ONLY',
      definition: { cedar: { statement: STATEMENT } },
    });
  });

  it('should refuse a statement that is shorter than the service takes', async () => {
    const input = { name: 'lc_short', enforcementMode: 'ACTIVE', statement: 'permit(a, b, c);' };
    const { status } = await callRoute(routes, `${ENGINES}/${ENGINE_ID}/policies`, 'POST', input);
    expect(status).toBe(400);
  });

  it('should send only what changed, and refuse a save from an old page', async () => {
    // Arrange
    controlMock.on(GetPolicyCommand).resolves(STORED_POLICY);
    controlMock.on(UpdatePolicyCommand).resolves(STORED_POLICY);

    // Act
    const saved = await callRoute(routes, POLICY, 'PATCH', { enforcementMode: 'LOG_ONLY', loaded });
    const refused = await callRoute(routes, POLICY, 'PATCH', {
      statement: STATEMENT,
      loaded: outdated,
    });

    // Assert
    expect(saved.status).toBe(200);
    expect(refused).toMatchObject({ status: 409, body: { error: { code: 'ChangedSinceOpened' } } });
    const calls = controlMock.commandCalls(UpdatePolicyCommand);
    expect(calls.map(({ args }) => args[0].input)).toEqual([
      { policyEngineId: ENGINE_ID, policyId: POLICY_ID, enforcementMode: 'LOG_ONLY' },
    ]);
  });

  it('should keep the language of a policy whose statement changes', async () => {
    // Arrange
    controlMock.on(GetPolicyCommand).resolves({
      ...STORED_POLICY,
      definition: { policy: { statement: 'a guardrail policy' } },
    });
    controlMock.on(UpdatePolicyCommand).resolves(STORED_POLICY);

    // Act
    await callRoute(routes, POLICY, 'PATCH', { statement: STATEMENT });

    // Assert
    expect(controlMock.commandCalls(UpdatePolicyCommand)[0]?.args[0].input.definition).toEqual({
      policy: { statement: STATEMENT },
    });
  });
});
