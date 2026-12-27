import {
  BedrockAgentCoreControlClient,
  CreateEvaluatorCommand,
  CreateOnlineEvaluationConfigCommand,
  GetEvaluatorCommand,
  type GetEvaluatorResponse,
  GetOnlineEvaluationConfigCommand,
  type GetOnlineEvaluationConfigResponse,
  ListEvaluatorsCommand,
  ListOnlineEvaluationConfigsCommand,
  UpdateEvaluatorCommand,
  UpdateOnlineEvaluationConfigCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestAgentCoreContext, withApiErrors } from '../agentcore-test-context.js';
import { createEvaluationsRoutes } from './routes.js';

const controlMock = mockClient(BedrockAgentCoreControlClient);
const routes = withApiErrors(createEvaluationsRoutes(createTestAgentCoreContext()));

const EVALUATORS = '/evaluators';
const EVALUATOR_ID = 'lc_tone-abcdefghij';
const CONFIGURATIONS = '/evaluation-configurations';
const CONFIGURATION_ID = 'lc_live-abcdefghij';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-evaluations';
const CREATED_AT = new Date('2026-12-20T10:00:00Z');
const UPDATED_AT = new Date('2026-12-21T10:00:00Z');
const loaded = { updatedAt: UPDATED_AT.toISOString() };
const outdated = { updatedAt: CREATED_AT.toISOString() };

const STORED_EVALUATOR: GetEvaluatorResponse = {
  evaluatorId: EVALUATOR_ID,
  evaluatorArn: `arn:aws:bedrock-agentcore:us-east-1:000000000000:evaluator/${EVALUATOR_ID}`,
  evaluatorName: 'lc_tone',
  evaluatorType: 'Custom',
  description: 'Is the tone right?',
  level: 'TRACE',
  status: 'ACTIVE',
  lockedForModification: false,
  createdAt: CREATED_AT,
  updatedAt: UPDATED_AT,
  evaluatorConfig: {
    llmAsAJudge: {
      instructions: 'Judge {assistant_turn}',
      ratingScale: { numerical: [{ label: 'Bad', definition: 'Rude', value: 0 }] },
      modelConfig: {
        bedrockEvaluatorModelConfig: {
          modelId: 'amazon.nova-lite-v1:0',
          inferenceConfig: { maxTokens: 100, temperature: 0.5, stopSequences: ['END'] },
          additionalModelRequestFields: { top_k: 5 },
        },
      },
    },
  },
};

const STORED_CONFIGURATION: GetOnlineEvaluationConfigResponse = {
  onlineEvaluationConfigId: CONFIGURATION_ID,
  onlineEvaluationConfigArn: `arn:aws:bedrock-agentcore:us-east-1:000000000000:online-evaluation-config/${CONFIGURATION_ID}`,
  onlineEvaluationConfigName: 'lc_live',
  description: undefined,
  status: 'ACTIVE',
  executionStatus: 'ENABLED',
  createdAt: CREATED_AT,
  updatedAt: UPDATED_AT,
  rule: {
    samplingConfig: { samplingPercentage: 10 },
    filters: [{ key: 'tier', operator: 'Equals', value: { stringValue: 'gold' } }],
    sessionConfig: { sessionTimeoutMinutes: 15 },
  },
  dataSourceConfig: {
    cloudWatchLogs: { serviceNames: ['shop.DEFAULT'], logGroupNames: ['/aws/shop'] },
  },
  evaluators: [{ evaluatorId: 'Builtin.Correctness' }],
  evaluationExecutionRoleArn: ROLE_ARN,
  outputConfig: { cloudWatchConfig: { logGroupName: '/aws/results' } },
};

beforeEach(() => {
  controlMock.reset();
  controlMock.on(GetEvaluatorCommand).resolves(STORED_EVALUATOR);
  controlMock.on(GetOnlineEvaluationConfigCommand).resolves(STORED_CONFIGURATION);
  controlMock.on(UpdateEvaluatorCommand).resolves({});
  controlMock.on(UpdateOnlineEvaluationConfigCommand).resolves({});
});

function updatedEvaluator() {
  return controlMock.commandCalls(UpdateEvaluatorCommand)[0]?.args[0].input;
}

function updatedConfiguration() {
  return controlMock.commandCalls(UpdateOnlineEvaluationConfigCommand)[0]?.args[0].input;
}

describe('evaluators', () => {
  it('should list the evaluators of every page', async () => {
    controlMock
      .on(ListEvaluatorsCommand)
      .resolvesOnce({
        evaluators: [
          { ...STORED_EVALUATOR, evaluatorType: 'Builtin', lockedForModification: true },
        ],
        nextToken: 'next',
      })
      .resolvesOnce({ evaluators: [{ ...STORED_EVALUATOR, evaluatorType: 'Custom' }] });
    const { body } = await callRoute(routes, EVALUATORS);
    expect(body).toMatchObject({
      evaluators: [
        { id: EVALUATOR_ID, type: 'Builtin', isLocked: true },
        { id: EVALUATOR_ID, type: 'Custom', isLocked: false },
      ],
    });
  });

  it('should answer the settings of a judge and name those without a field', async () => {
    const { body } = await callRoute(routes, `${EVALUATORS}/${EVALUATOR_ID}`);
    expect(body).toMatchObject({
      evaluator: {
        judge: {
          instructions: 'Judge {assistant_turn}',
          modelId: 'amazon.nova-lite-v1:0',
          maxTokens: 100,
          temperature: 0.5,
          topP: null,
          ratingScale: {
            type: 'NUMERICAL',
            levels: [{ label: 'Bad', definition: 'Rude', value: 0 }],
          },
          otherSettings: ['additionalModelRequestFields', 'stopSequences'],
        },
        lambda: null,
      },
    });
  });

  it('should create an evaluator that calls a Lambda function', async () => {
    // Arrange
    controlMock.on(CreateEvaluatorCommand).resolves({ evaluatorId: EVALUATOR_ID });
    const functionArn = 'arn:aws:lambda:us-east-1:000000000000:function:lc-judge';

    // Act
    const { status } = await callRoute(routes, EVALUATORS, 'POST', {
      name: 'lc_code',
      level: 'TOOL_CALL',
      lambda: { functionArn, timeoutSeconds: 30 },
    });

    // Assert
    expect(status).toBe(201);
    const [call] = controlMock.commandCalls(CreateEvaluatorCommand);
    expect(call?.args[0].input).toEqual({
      evaluatorName: 'lc_code',
      level: 'TOOL_CALL',
      evaluatorConfig: {
        codeBased: { lambdaConfig: { lambdaArn: functionArn, lambdaTimeoutInSeconds: 30 } },
      },
    });
  });

  it('should refuse an evaluator without a judge or a function', async () => {
    const input = { name: 'lc_none', level: 'TRACE' };
    expect((await callRoute(routes, EVALUATORS, 'POST', input)).status).toBe(400);
  });

  it('should keep the settings of the judge that the request does not name', async () => {
    const { status } = await callRoute(routes, `${EVALUATORS}/${EVALUATOR_ID}`, 'PATCH', {
      judge: { temperature: null, topP: 0.9 },
      loaded,
    });
    expect(status).toBe(200);
    expect(updatedEvaluator()).toEqual({
      evaluatorId: EVALUATOR_ID,
      evaluatorConfig: {
        llmAsAJudge: {
          ...STORED_EVALUATOR.evaluatorConfig?.llmAsAJudge,
          modelConfig: {
            bedrockEvaluatorModelConfig: {
              modelId: 'amazon.nova-lite-v1:0',
              inferenceConfig: { maxTokens: 100, topP: 0.9, stopSequences: ['END'] },
              additionalModelRequestFields: { top_k: 5 },
            },
          },
        },
      },
    });
  });

  it('should leave the configuration out when only the description changes', async () => {
    const input = { description: 'New', loaded };
    await callRoute(routes, `${EVALUATORS}/${EVALUATOR_ID}`, 'PATCH', input);
    expect(updatedEvaluator()).toEqual({ evaluatorId: EVALUATOR_ID, description: 'New' });
  });

  it('should refuse a save from an evaluator that was changed elsewhere', async () => {
    const input = { description: 'New', loaded: outdated };
    const answer = await callRoute(routes, `${EVALUATORS}/${EVALUATOR_ID}`, 'PATCH', input);
    expect(answer.status).toBe(409);
    expect(answer.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
    expect(updatedEvaluator()).toBeUndefined();
  });
});

describe('evaluation configurations', () => {
  it('should list the configurations of every page', async () => {
    controlMock
      .on(ListOnlineEvaluationConfigsCommand)
      .resolvesOnce({ onlineEvaluationConfigs: [STORED_CONFIGURATION], nextToken: 'next' })
      .resolvesOnce({
        onlineEvaluationConfigs: [{ ...STORED_CONFIGURATION, executionStatus: 'DISABLED' }],
      });
    const { body } = await callRoute(routes, CONFIGURATIONS);
    expect(body).toMatchObject({
      evaluationConfigurations: [
        { id: CONFIGURATION_ID, isEnabled: true, updatedAt: loaded.updatedAt },
        { id: CONFIGURATION_ID, isEnabled: false },
      ],
    });
  });

  it('should create a configuration with typed filter values', async () => {
    // Arrange
    controlMock
      .on(CreateOnlineEvaluationConfigCommand)
      .resolves({ onlineEvaluationConfigId: CONFIGURATION_ID });

    // Act
    const { status, body } = await callRoute(routes, CONFIGURATIONS, 'POST', {
      name: 'lc_live',
      serviceNames: ['shop.DEFAULT'],
      logGroupNames: ['/aws/shop'],
      evaluatorIds: ['Builtin.Correctness'],
      samplingPercentage: 10,
      filters: [
        { key: 'tier', operator: 'Equals', value: 'gold' },
        { key: 'tokens', operator: 'GreaterThan', value: 100 },
        { key: 'paid', operator: 'Equals', value: true },
      ],
      roleArn: ROLE_ARN,
      isEnabled: false,
    });

    // Assert
    expect(status).toBe(201);
    const [call] = controlMock.commandCalls(CreateOnlineEvaluationConfigCommand);
    expect(call?.args[0].input).toEqual({
      onlineEvaluationConfigName: 'lc_live',
      enableOnCreate: false,
      dataSourceConfig: {
        cloudWatchLogs: { serviceNames: ['shop.DEFAULT'], logGroupNames: ['/aws/shop'] },
      },
      evaluators: [{ evaluatorId: 'Builtin.Correctness' }],
      evaluationExecutionRoleArn: ROLE_ARN,
      rule: {
        samplingConfig: { samplingPercentage: 10 },
        filters: [
          { key: 'tier', operator: 'Equals', value: { stringValue: 'gold' } },
          { key: 'tokens', operator: 'GreaterThan', value: { doubleValue: 100 } },
          { key: 'paid', operator: 'Equals', value: { booleanValue: true } },
        ],
      },
    });
    expect(body).toMatchObject({
      evaluationConfiguration: {
        filters: [{ key: 'tier', operator: 'Equals', value: 'gold' }],
        sessionTimeoutMinutes: 15,
        outputLogGroupName: '/aws/results',
      },
    });
  });

  it('should keep the filters and the timeout when only the sampling changes', async () => {
    const input = { samplingPercentage: 20, loaded };
    await callRoute(routes, `${CONFIGURATIONS}/${CONFIGURATION_ID}`, 'PATCH', input);
    expect(updatedConfiguration()).toEqual({
      onlineEvaluationConfigId: CONFIGURATION_ID,
      rule: { ...STORED_CONFIGURATION.rule, samplingConfig: { samplingPercentage: 20 } },
    });
  });

  it('should replace the log groups by prefixes and keep the service name', async () => {
    const input = { logGroupNames: [], logGroupNamePrefixes: ['/aws/'], loaded };
    await callRoute(routes, `${CONFIGURATIONS}/${CONFIGURATION_ID}`, 'PATCH', input);
    expect(updatedConfiguration()?.dataSourceConfig).toEqual({
      cloudWatchLogs: { serviceNames: ['shop.DEFAULT'], logGroupNamePrefixes: ['/aws/'] },
    });
  });

  it.each([
    ['neither names nor prefixes', { logGroupNames: [], logGroupNamePrefixes: [] }],
    ['names and prefixes', { logGroupNames: ['/aws/a'], logGroupNamePrefixes: ['/aws/'] }],
  ])('should refuse %s of log groups', async (_case, logGroups) => {
    const path = `${CONFIGURATIONS}/${CONFIGURATION_ID}`;
    const create = {
      name: 'lc_shop',
      serviceNames: ['shop.DEFAULT'],
      evaluatorIds: ['Builtin.Correctness'],
      samplingPercentage: 10,
      roleArn: 'arn:aws:iam::000000000000:role/lc-role',
    };
    const created = await callRoute(routes, CONFIGURATIONS, 'POST', { ...create, ...logGroups });
    const updated = await callRoute(routes, path, 'PATCH', { ...logGroups, loaded });
    expect([created.status, updated.status]).toEqual([400, 400]);
    expect(created.body).toMatchObject({
      error: { message: expect.stringContaining('either names or name prefixes') },
    });
    expect(updatedConfiguration()).toBeUndefined();
  });

  it('should take the names away when only prefixes are sent', async () => {
    const input = { logGroupNamePrefixes: ['/aws/'], loaded };
    await callRoute(routes, `${CONFIGURATIONS}/${CONFIGURATION_ID}`, 'PATCH', input);
    expect(updatedConfiguration()?.dataSourceConfig).toEqual({
      cloudWatchLogs: { serviceNames: ['shop.DEFAULT'], logGroupNamePrefixes: ['/aws/'] },
    });
  });

  it('should send nothing but the new status when a configuration is disabled', async () => {
    const input = { isEnabled: false };
    await callRoute(routes, `${CONFIGURATIONS}/${CONFIGURATION_ID}`, 'PATCH', input);
    expect(updatedConfiguration()).toEqual({
      onlineEvaluationConfigId: CONFIGURATION_ID,
      executionStatus: 'DISABLED',
    });
  });

  it('should refuse a save from a configuration that was changed elsewhere', async () => {
    const path = `${CONFIGURATIONS}/${CONFIGURATION_ID}`;
    const input = { samplingPercentage: 20, loaded: outdated };
    const { status } = await callRoute(routes, path, 'PATCH', input);
    expect(status).toBe(409);
    expect(updatedConfiguration()).toBeUndefined();
  });
});
