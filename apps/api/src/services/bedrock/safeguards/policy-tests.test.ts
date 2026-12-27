import {
  BedrockClient,
  ConflictException,
  CreateAutomatedReasoningPolicyTestCaseCommand,
  DeleteAutomatedReasoningPolicyTestCaseCommand,
  GetAutomatedReasoningPolicyTestCaseCommand,
  GetAutomatedReasoningPolicyTestResultCommand,
  ListAutomatedReasoningPoliciesCommand,
  ListAutomatedReasoningPolicyBuildWorkflowsCommand,
  ListAutomatedReasoningPolicyTestCasesCommand,
  ResourceNotFoundException,
  StartAutomatedReasoningPolicyTestWorkflowCommand,
  UpdateAutomatedReasoningPolicyTestCaseCommand,
} from '@aws-sdk/client-bedrock';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestBedrockContext, withApiErrors } from '../bedrock-test-context.js';
import { createSafeguardsRoutes } from './routes.js';

const bedrockMock = mockClient(BedrockClient);
const routes = withApiErrors(createSafeguardsRoutes(createTestBedrockContext()));

const POLICY_ID = 'pol123abc456';
const POLICY_ARN = `arn:aws:bedrock:us-east-1:000000000000:automated-reasoning-policy/${POLICY_ID}`;
const CREATED_AT = new Date('2026-12-20T10:00:00.000Z');
const UPDATED_AT = new Date('2026-12-20T10:05:00.250Z');
const TESTS_PATH = `/automated-reasoning-policies/${POLICY_ID}/tests`;
const TEST_PATH = `${TESTS_PATH}/TEST00000001`;
const RUNS_PATH = `/automated-reasoning-policies/${POLICY_ID}/test-runs`;

const TEST_CASE = {
  testCaseId: 'TEST00000001',
  queryContent: 'Can I work remotely?',
  guardContent: 'Yes.',
  expectedAggregatedFindingsResult: 'VALID' as const,
  confidenceThreshold: 0.8,
  createdAt: CREATED_AT,
  updatedAt: UPDATED_AT,
};
const TEST_DTO = {
  id: 'TEST00000001',
  input: 'Can I work remotely?',
  output: 'Yes.',
  expectedResult: 'VALID',
  confidenceThreshold: 0.8,
  createdAt: CREATED_AT.toISOString(),
  updatedAt: UPDATED_AT.toISOString(),
};
const SETTINGS = {
  input: 'Can I work remotely?',
  output: 'Yes.',
  expectedResult: 'VALID',
  confidenceThreshold: 0.8,
};

function build(buildWorkflowId: string, createdAt: string, overrides: object = {}) {
  return {
    policyArn: POLICY_ARN,
    buildWorkflowId,
    status: 'COMPLETED' as const,
    buildWorkflowType: 'IMPORT_POLICY' as const,
    createdAt: new Date(createdAt),
    updatedAt: new Date(createdAt),
    ...overrides,
  };
}

function notFound(): ResourceNotFoundException {
  return new ResourceNotFoundException({
    message: 'Not there.',
    $metadata: { httpStatusCode: 404 },
  });
}

function lastUpdate() {
  return bedrockMock.commandCalls(UpdateAutomatedReasoningPolicyTestCaseCommand).at(-1)?.args[0]
    .input;
}

beforeEach(() => {
  bedrockMock.reset();
  bedrockMock.on(ListAutomatedReasoningPoliciesCommand).resolves({
    automatedReasoningPolicySummaries: [
      {
        policyArn: POLICY_ARN,
        policyId: POLICY_ID,
        name: 'lc-policy',
        version: 'DRAFT',
        createdAt: CREATED_AT,
        updatedAt: UPDATED_AT,
      },
    ],
  });
  bedrockMock.on(ListAutomatedReasoningPolicyBuildWorkflowsCommand).resolves({
    automatedReasoningPolicyBuildWorkflowSummaries: [],
  });
  bedrockMock.on(GetAutomatedReasoningPolicyTestCaseCommand).resolves({
    policyArn: POLICY_ARN,
    testCase: TEST_CASE,
  });
});

describe('Automated Reasoning tests', () => {
  describe('list', () => {
    it('should answer the results on the latest completed build that made a definition', async () => {
      // Arrange
      const unrun = { ...TEST_CASE, testCaseId: 'TEST00000002', createdAt: UPDATED_AT };
      bedrockMock
        .on(ListAutomatedReasoningPolicyTestCasesCommand)
        .resolves({ testCases: [unrun, TEST_CASE] });
      bedrockMock.on(ListAutomatedReasoningPolicyBuildWorkflowsCommand).resolves({
        automatedReasoningPolicyBuildWorkflowSummaries: [
          build('old', '2026-12-20T10:00:00.000Z'),
          build('latest', '2026-12-20T11:00:00.000Z'),
          build('scenarios', '2026-12-20T12:00:00.000Z', {
            buildWorkflowType: 'GENERATE_POLICY_SCENARIOS',
          }),
          build('running', '2026-12-20T13:00:00.000Z', { status: 'BUILDING' }),
        ],
      });
      bedrockMock.on(GetAutomatedReasoningPolicyTestResultCommand).rejects(notFound());
      bedrockMock
        .on(GetAutomatedReasoningPolicyTestResultCommand, {
          buildWorkflowId: 'latest',
          testCaseId: 'TEST00000001',
        })
        .resolves({
          testResult: {
            testCase: TEST_CASE,
            policyArn: POLICY_ARN,
            testRunStatus: 'COMPLETED',
            testRunResult: 'FAILED',
            aggregatedTestFindingsResult: 'NO_TRANSLATION',
            updatedAt: UPDATED_AT,
          },
        });

      // Act
      const response = await callRoute(routes, TESTS_PATH);

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          buildWorkflowId: 'latest',
          tests: [
            {
              ...TEST_DTO,
              result: {
                status: 'COMPLETED',
                runResult: 'FAILED',
                actualResult: 'NO_TRANSLATION',
                updatedAt: UPDATED_AT.toISOString(),
              },
            },
            {
              ...TEST_DTO,
              id: 'TEST00000002',
              createdAt: UPDATED_AT.toISOString(),
              result: null,
            },
          ],
        },
      });
    });

    it('should ask for no result without a completed build', async () => {
      // Arrange
      bedrockMock
        .on(ListAutomatedReasoningPolicyTestCasesCommand)
        .resolves({ testCases: [TEST_CASE] });

      // Act
      const response = await callRoute(routes, TESTS_PATH);

      // Assert
      expect(response.body).toEqual({
        buildWorkflowId: null,
        tests: [{ ...TEST_DTO, result: null }],
      });
      expect(bedrockMock.commandCalls(GetAutomatedReasoningPolicyTestResultCommand)).toHaveLength(
        0,
      );
    });
  });

  describe('create', () => {
    it('should create a test and leave out what it has not', async () => {
      // Arrange
      bedrockMock
        .on(CreateAutomatedReasoningPolicyTestCaseCommand)
        .resolves({ policyArn: POLICY_ARN, testCaseId: 'TEST00000001' });

      // Act
      const response = await callRoute(routes, TESTS_PATH, 'POST', {
        output: 'Yes.',
        expectedResult: 'NO_TRANSLATION',
      });

      // Assert
      expect(response).toEqual({ status: 201, body: { test: TEST_DTO } });
      const [create] = bedrockMock.commandCalls(CreateAutomatedReasoningPolicyTestCaseCommand);
      expect(create?.args[0].input).toEqual({
        policyArn: POLICY_ARN,
        queryContent: undefined,
        guardContent: 'Yes.',
        expectedAggregatedFindingsResult: 'NO_TRANSLATION',
        confidenceThreshold: undefined,
      });
    });

    it('should answer 500 when the created test cannot be read', async () => {
      // Arrange
      bedrockMock
        .on(CreateAutomatedReasoningPolicyTestCaseCommand)
        .resolves({ policyArn: POLICY_ARN, testCaseId: 'TEST00000001' });
      bedrockMock.on(GetAutomatedReasoningPolicyTestCaseCommand).rejects(notFound());

      // Act
      const response = await callRoute(routes, TESTS_PATH, 'POST', SETTINGS);

      // Assert
      expect(response.status).toBe(500);
    });

    it.each([
      ['an empty output', { ...SETTINGS, output: '' }],
      ['an input over 1,024 characters', { ...SETTINGS, input: 'x'.repeat(1025) }],
      ['an output over 2,048 characters', { ...SETTINGS, output: 'x'.repeat(2049) }],
      ['a threshold over 1', { ...SETTINGS, confidenceThreshold: 1.1 }],
      ['an unknown result', { ...SETTINGS, expectedResult: 'NOPE' }],
    ])('should refuse %s', async (_case, body) => {
      // Act
      const response = await callRoute(routes, TESTS_PATH, 'POST', body);

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('update', () => {
    beforeEach(() => {
      bedrockMock.on(UpdateAutomatedReasoningPolicyTestCaseCommand).resolves({});
    });

    it('should save the edit with the date of the state that it read', async () => {
      // Act
      const response = await callRoute(routes, TEST_PATH, 'PUT', {
        output: 'No.',
        expectedResult: 'INVALID',
        loaded: SETTINGS,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(lastUpdate()).toEqual({
        policyArn: POLICY_ARN,
        testCaseId: 'TEST00000001',
        queryContent: undefined,
        guardContent: 'No.',
        expectedAggregatedFindingsResult: 'INVALID',
        confidenceThreshold: undefined,
        lastUpdatedAt: UPDATED_AT,
      });
    });

    it('should keep the texts that were changed elsewhere when only the threshold is new', async () => {
      // Arrange
      const loaded = { ...SETTINGS, input: 'An older question?' };

      // Act
      const response = await callRoute(routes, TEST_PATH, 'PUT', {
        ...loaded,
        confidenceThreshold: 0.5,
        loaded,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(lastUpdate()).toMatchObject({
        queryContent: 'Can I work remotely?',
        guardContent: 'Yes.',
        confidenceThreshold: 0.5,
      });
    });

    it('should refuse a new expected result for texts that were changed elsewhere', async () => {
      // Arrange
      const loaded = { ...SETTINGS, output: 'An older answer.' };

      // Act
      const response = await callRoute(routes, TEST_PATH, 'PUT', {
        ...loaded,
        expectedResult: 'INVALID',
        loaded,
      });

      // Assert
      expect(response).toMatchObject({
        status: 409,
        body: { error: { code: 'ChangedSinceOpened' } },
      });
      expect(lastUpdate()).toBeUndefined();
    });

    it('should let a stored text pass that the form would refuse', async () => {
      // Arrange
      const stored = { ...SETTINGS, output: '' };
      bedrockMock.on(GetAutomatedReasoningPolicyTestCaseCommand).resolves({
        policyArn: POLICY_ARN,
        testCase: { ...TEST_CASE, guardContent: '' },
      });

      // Act
      const response = await callRoute(routes, TEST_PATH, 'PUT', {
        ...stored,
        confidenceThreshold: 0.5,
        loaded: stored,
      });

      // Assert
      expect(response.status).toBe(204);
    });
  });

  it('should delete a test in the state that the page shows, and answer 409 for another', async () => {
    // Arrange
    bedrockMock
      .on(DeleteAutomatedReasoningPolicyTestCaseCommand)
      .resolvesOnce({})
      .rejects(
        new ConflictException({ message: 'It changed.', $metadata: { httpStatusCode: 400 } }),
      );
    const path = `${TEST_PATH}?updatedAt=${UPDATED_AT.toISOString()}`;

    // Act
    const deleted = await callRoute(routes, path, 'DELETE');
    const changed = await callRoute(routes, path, 'DELETE');

    // Assert
    expect([deleted.status, changed.status]).toEqual([204, 409]);
    const [deletion] = bedrockMock.commandCalls(DeleteAutomatedReasoningPolicyTestCaseCommand);
    expect(deletion?.args[0].input).toEqual({
      policyArn: POLICY_ARN,
      testCaseId: 'TEST00000001',
      lastUpdatedAt: UPDATED_AT,
    });
  });

  it('should run all tests, or only the given ones', async () => {
    // Arrange
    bedrockMock
      .on(StartAutomatedReasoningPolicyTestWorkflowCommand)
      .resolves({ policyArn: POLICY_ARN });

    // Act
    const all = await callRoute(routes, RUNS_PATH, 'POST', { buildWorkflowId: 'latest' });
    const one = await callRoute(routes, RUNS_PATH, 'POST', {
      buildWorkflowId: 'latest',
      testIds: ['TEST00000001'],
    });

    // Assert
    expect([all.status, one.status]).toEqual([204, 204]);
    expect(
      bedrockMock
        .commandCalls(StartAutomatedReasoningPolicyTestWorkflowCommand)
        .map((call) => call.args[0].input),
    ).toEqual([
      { policyArn: POLICY_ARN, buildWorkflowId: 'latest', testCaseIds: undefined },
      { policyArn: POLICY_ARN, buildWorkflowId: 'latest', testCaseIds: ['TEST00000001'] },
    ]);
  });
});
