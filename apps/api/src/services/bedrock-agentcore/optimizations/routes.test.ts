import {
  BedrockAgentCoreClient,
  CreateABTestCommand,
  DeleteABTestCommand,
  GetABTestCommand,
  type GetABTestResponse,
  ListABTestsCommand,
  UpdateABTestCommand,
} from '@aws-sdk/client-bedrock-agentcore';
import {
  BedrockAgentCoreControlClient,
  GetGatewayCommand,
  ResourceNotFoundException,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestAgentCoreContext, withApiErrors } from '../agentcore-test-context.js';
import { createOptimizationsRoutes } from './routes.js';

const dataMock = mockClient(BedrockAgentCoreClient);
const controlMock = mockClient(BedrockAgentCoreControlClient);
const routes = withApiErrors(createOptimizationsRoutes(createTestAgentCoreContext()));

const ARN = 'arn:aws:bedrock-agentcore:us-east-1:000000000000';
const TEST_ID = 'lc_prompt-abcdefghij';
const TESTS = '/ab-tests';
const TEST = `${TESTS}/${TEST_ID}`;
const GATEWAY_ID = 'lc-shop-abcdefghij';
const GATEWAY_ARN = `${ARN}:gateway/${GATEWAY_ID}`;
const BUNDLE_ARN = `${ARN}:configuration-bundle/lc_bundle-abcdefghij`;
const EVALUATION_ARN = `${ARN}:online-evaluation-config/lc_live-abcdefghij`;
const OTHER_EVALUATION_ARN = `${ARN}:online-evaluation-config/lc_other-abcdefghij`;
const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-optimizations';
const CREATED_AT = new Date('2026-12-20T10:00:00Z');

const STORED: GetABTestResponse = {
  abTestId: TEST_ID,
  abTestArn: `${ARN}:ab-test/${TEST_ID}`,
  name: 'lc_prompt',
  description: 'A shorter prompt',
  status: 'ACTIVE',
  executionStatus: 'RUNNING',
  gatewayArn: GATEWAY_ARN,
  variants: [
    { name: 'C', weight: 80, variantConfiguration: { target: { name: 'stable' } } },
    { name: 'T1', weight: 20, variantConfiguration: { target: { name: 'next' } } },
  ],
  gatewayFilter: { targetPaths: ['/shop'] },
  evaluationConfig: { onlineEvaluationConfigArn: EVALUATION_ARN },
  roleArn: ROLE_ARN,
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT,
  startedAt: CREATED_AT,
};

const variants = {
  control: { type: 'TARGET', targetName: 'stable' },
  treatment: { type: 'TARGET', targetName: 'next' },
  treatmentPercentage: 20,
};
const evaluation = { sharedArn: EVALUATION_ARN, controlArn: null, treatmentArn: null };
const newTest = {
  name: 'lc_prompt',
  gatewayId: GATEWAY_ID,
  variants,
  evaluation,
  roleArn: ROLE_ARN,
};

beforeEach(() => {
  dataMock.reset();
  controlMock.reset();
  controlMock.on(GetGatewayCommand).resolves({ gatewayArn: GATEWAY_ARN });
  dataMock.on(GetABTestCommand).resolves(STORED);
  dataMock.on(CreateABTestCommand).resolves({ abTestId: TEST_ID });
  dataMock.on(UpdateABTestCommand).resolves({});
});

function created() {
  return dataMock.commandCalls(CreateABTestCommand)[0]?.args[0].input;
}

function updated() {
  return dataMock.commandCalls(UpdateABTestCommand)[0]?.args[0].input;
}

describe('reading A/B tests', () => {
  it('should list the A/B tests of every page', async () => {
    const summary = { ...STORED, abTestArn: STORED.abTestArn };
    dataMock
      .on(ListABTestsCommand)
      .resolvesOnce({ abTests: [summary as never], nextToken: 'next' })
      .resolvesOnce({ abTests: [{ ...summary, name: 'lc_second' } as never] });
    const { body } = await callRoute(routes, TESTS);
    expect(body).toMatchObject({
      abTests: [
        { id: TEST_ID, name: 'lc_prompt', status: 'ACTIVE', executionStatus: 'RUNNING' },
        { name: 'lc_second' },
      ],
    });
  });

  it('should answer the variants, the filter and the evaluation of a test', async () => {
    const { body } = await callRoute(routes, TEST);
    expect(body).toMatchObject({
      abTest: {
        gatewayId: GATEWAY_ID,
        variants,
        targetPath: '/shop',
        evaluation,
        startedAt: CREATED_AT.toISOString(),
        stoppedAt: null,
      },
    });
  });

  it('should answer null for a variant that was stored without a candidate', async () => {
    dataMock.on(GetABTestCommand).resolves({
      ...STORED,
      gatewayFilter: {},
      variants: [{ name: 'C', weight: 80, variantConfiguration: {} }, STORED.variants![1]!],
    });
    const { body } = await callRoute(routes, TEST);
    expect(body).toMatchObject({
      abTest: { variants: { ...variants, control: null }, targetPath: null },
    });
  });
});

describe('a variant with a target and a configuration bundle', () => {
  const versionId = '5b8e11bf-7fa3-4714-9ff2-da4724d77ae4';
  const variantConfiguration = {
    target: { name: 'stable' },
    configurationBundle: { bundleArn: BUNDLE_ARN, bundleVersion: versionId },
  };
  const both = {
    ...variants,
    control: {
      type: 'TARGET_AND_BUNDLE',
      targetName: 'stable',
      bundleArn: BUNDLE_ARN,
      versionId,
    },
  };

  beforeEach(() => {
    dataMock.on(GetABTestCommand).resolves({
      ...STORED,
      variants: [{ name: 'C', weight: 80, variantConfiguration }, STORED.variants![1]!],
    });
  });

  it('should answer both', async () => {
    const { body } = await callRoute(routes, TEST);
    expect(body).toMatchObject({ abTest: { variants: both } });
  });

  it('should keep both when only the traffic changes', async () => {
    const { status } = await callRoute(routes, TEST, 'PATCH', {
      variants: { ...both, treatmentPercentage: 50 },
      loaded: { variants: both },
    });
    expect(status).toBe(200);
    expect(updated()?.variants).toEqual([
      { name: 'C', weight: 50, variantConfiguration },
      { name: 'T1', weight: 50, variantConfiguration: { target: { name: 'next' } } },
    ]);
  });

  it('should refuse the save of a page that knows only the target', async () => {
    const { status } = await callRoute(routes, TEST, 'PATCH', {
      variants: { ...variants, treatmentPercentage: 50 },
      loaded: { variants },
    });
    expect(status).toBe(409);
    expect(updated()).toBeUndefined();
  });
});

describe('creating an A/B test', () => {
  it('should send the ARN of the gateway and give the control the rest of the traffic', async () => {
    const { status } = await callRoute(routes, TESTS, 'POST', newTest);
    expect(status).toBe(201);
    expect(created()).toEqual({
      name: 'lc_prompt',
      description: undefined,
      gatewayArn: GATEWAY_ARN,
      variants: STORED.variants,
      gatewayFilter: undefined,
      evaluationConfig: { onlineEvaluationConfigArn: EVALUATION_ARN },
      roleArn: ROLE_ARN,
      enableOnCreate: false,
    });
  });

  it('should send bundle versions and one evaluation configuration for each variant', async () => {
    await callRoute(routes, TESTS, 'POST', {
      ...newTest,
      isStarted: true,
      variants: {
        ...variants,
        treatment: { type: 'BUNDLE', bundleArn: BUNDLE_ARN, versionId: 'v2' },
      },
      evaluation: {
        sharedArn: null,
        controlArn: EVALUATION_ARN,
        treatmentArn: OTHER_EVALUATION_ARN,
      },
    });
    expect(created()).toMatchObject({
      enableOnCreate: true,
      variants: [
        { name: 'C' },
        {
          name: 'T1',
          variantConfiguration: {
            configurationBundle: { bundleArn: BUNDLE_ARN, bundleVersion: 'v2' },
          },
        },
      ],
      evaluationConfig: {
        perVariantOnlineEvaluationConfig: [
          { name: 'C', onlineEvaluationConfigArn: EVALUATION_ARN },
          { name: 'T1', onlineEvaluationConfigArn: OTHER_EVALUATION_ARN },
        ],
      },
    });
  });

  it('should create nothing when the gateway is gone', async () => {
    controlMock
      .on(GetGatewayCommand)
      .rejects(
        new ResourceNotFoundException({ message: 'gone', $metadata: { httpStatusCode: 404 } }),
      );
    const { status } = await callRoute(routes, TESTS, 'POST', newTest);
    expect(status).toBe(404);
    expect(created()).toBeUndefined();
  });

  it.each([
    ['no traffic for the treatment', { variants: { ...variants, treatmentPercentage: 0 } }],
    ['no traffic for the control', { variants: { ...variants, treatmentPercentage: 100 } }],
    ['no evaluation', { evaluation: { sharedArn: null, controlArn: null, treatmentArn: null } }],
    [
      'an evaluation for one variant only',
      { evaluation: { sharedArn: null, controlArn: EVALUATION_ARN, treatmentArn: null } },
    ],
    ['a name with a hyphen', { name: 'lc-prompt' }],
  ])('should refuse %s', async (_reason, changes) => {
    const { status } = await callRoute(routes, TESTS, 'POST', { ...newTest, ...changes });
    expect(status).toBe(400);
    expect(created()).toBeUndefined();
  });
});

describe('changing an A/B test', () => {
  it('should send only what was changed', async () => {
    const { status } = await callRoute(routes, TEST, 'PATCH', {
      description: 'Another prompt',
      loaded: { description: 'A shorter prompt' },
    });
    expect(status).toBe(200);
    expect(updated()).toEqual({ abTestId: TEST_ID, description: 'Another prompt' });
  });

  it('should send a filter without paths when the path was removed', async () => {
    await callRoute(routes, TEST, 'PATCH', { targetPath: null, loaded: { targetPath: '/shop' } });
    expect(updated()).toMatchObject({ gatewayFilter: {} });
  });

  it.each([
    [
      'the traffic',
      { variants: { ...variants, treatmentPercentage: 50 } },
      { variants: { ...variants, treatmentPercentage: 10 } },
    ],
    ['the target path', { targetPath: '/new' }, { targetPath: null }],
    [
      'the evaluation',
      { evaluation: { ...evaluation, sharedArn: OTHER_EVALUATION_ARN } },
      { evaluation: { ...evaluation, sharedArn: OTHER_EVALUATION_ARN } },
    ],
    ['the execution status', { executionStatus: 'RUNNING' }, { executionStatus: 'PAUSED' }],
  ])('should refuse the save when %s was changed meanwhile', async (_unit, changes, loaded) => {
    const { status } = await callRoute(routes, TEST, 'PATCH', { ...changes, loaded });
    expect(status).toBe(409);
    expect(updated()).toBeUndefined();
  });

  it('should save a setting of a test that was stopped meanwhile', async () => {
    dataMock.on(GetABTestCommand).resolves({ ...STORED, executionStatus: 'STOPPED' });
    const { status } = await callRoute(routes, TEST, 'PATCH', {
      variants: { ...variants, treatmentPercentage: 50 },
      loaded: { variants },
    });
    expect(status).toBe(200);
    expect(updated()).toMatchObject({ variants: [{ weight: 50 }, { weight: 50 }] });
  });

  it('should compare a stored variant without a candidate', async () => {
    dataMock.on(GetABTestCommand).resolves({
      ...STORED,
      variants: [{ name: 'C', weight: 80, variantConfiguration: {} }, STORED.variants![1]!],
    });
    const { status } = await callRoute(routes, TEST, 'PATCH', {
      variants,
      loaded: { variants: { ...variants, control: null } },
    });
    expect(status).toBe(200);
  });

  it('should not let a page set the test back to not started', async () => {
    const { status } = await callRoute(routes, TEST, 'PATCH', { executionStatus: 'NOT_STARTED' });
    expect(status).toBe(400);
  });
});

it('should delete an A/B test', async () => {
  dataMock.on(DeleteABTestCommand).resolves({});
  const { status } = await callRoute(routes, TEST, 'DELETE');
  expect(status).toBe(204);
  expect(dataMock.commandCalls(DeleteABTestCommand)[0]?.args[0].input).toEqual({
    abTestId: TEST_ID,
  });
});
