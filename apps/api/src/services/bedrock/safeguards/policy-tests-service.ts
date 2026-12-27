import {
  type AutomatedReasoningCheckResult,
  type AutomatedReasoningPolicyBuildWorkflowSummary,
  type AutomatedReasoningPolicyTestCase,
  type AutomatedReasoningPolicyTestResult,
  CreateAutomatedReasoningPolicyTestCaseCommand,
  DeleteAutomatedReasoningPolicyTestCaseCommand,
  GetAutomatedReasoningPolicyTestCaseCommand,
  GetAutomatedReasoningPolicyTestResultCommand,
  paginateListAutomatedReasoningPolicyBuildWorkflows,
  paginateListAutomatedReasoningPolicyTestCases,
  StartAutomatedReasoningPolicyTestWorkflowCommand,
  UpdateAutomatedReasoningPolicyTestCaseCommand,
} from '@aws-sdk/client-bedrock';
import { mergeEdit } from '../../shared/merge-edit.js';
import { readBack } from '../../shared/read-back.js';
import type { BedrockContext } from '../bedrock-context.js';
import { isNotFoundError } from '../build-assess/build-assess-format.js';
import { resolvePolicyArn } from './automated-reasoning-service.js';

/** Builds that make no definition: they don't take over the test results of the last one. */
const REPORT_BUILD_TYPES = new Set<string>([
  'GENERATE_POLICY_SCENARIOS',
  'GENERATE_FIDELITY_REPORT',
]);

export interface PolicyTestSettings {
  /** The question of a user. */
  input?: string;
  /** The answer of a model that is checked. */
  output: string;
  expectedResult?: AutomatedReasoningCheckResult;
  confidenceThreshold?: number;
}

export interface PolicyTestResultDto {
  /** "SCHEDULED", "IN_PROGRESS", "COMPLETED", ... */
  status: string;
  /** "PASSED" or "FAILED", null until the run is completed. */
  runResult: string | null;
  actualResult: string | null;
  updatedAt: string | null;
}

export interface PolicyTestDto {
  id: string;
  input: string | null;
  output: string;
  expectedResult: string;
  confidenceThreshold: number | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PolicyTestWithResultDto extends PolicyTestDto {
  /** Null while the test hasn't run on the build. */
  result: PolicyTestResultDto | null;
}

export interface PolicyTestsDto {
  /** The build that the results are for and that a run uses, null without a completed build. */
  buildWorkflowId: string | null;
  tests: PolicyTestWithResultDto[];
}

function toTestDto(test: AutomatedReasoningPolicyTestCase | undefined): PolicyTestDto {
  return {
    id: test?.testCaseId ?? '',
    input: test?.queryContent || null,
    output: test?.guardContent ?? '',
    expectedResult: test?.expectedAggregatedFindingsResult ?? '',
    confidenceThreshold: test?.confidenceThreshold ?? null,
    createdAt: test?.createdAt?.toISOString() ?? null,
    updatedAt: test?.updatedAt?.toISOString() ?? null,
  };
}

function toResultDto(result: AutomatedReasoningPolicyTestResult): PolicyTestResultDto {
  return {
    status: result.testRunStatus ?? '',
    runResult: result.testRunResult ?? null,
    actualResult: result.aggregatedTestFindingsResult ?? null,
    updatedAt: result.updatedAt?.toISOString() ?? null,
  };
}

async function latestCompletedBuildId(
  context: BedrockContext,
  policyArn: string,
): Promise<string | null> {
  const builds: AutomatedReasoningPolicyBuildWorkflowSummary[] = [];
  const pages = paginateListAutomatedReasoningPolicyBuildWorkflows(
    { client: context.bedrock() },
    { policyArn },
  );
  for await (const page of pages) {
    builds.push(...(page.automatedReasoningPolicyBuildWorkflowSummaries ?? []));
  }
  const [latest] = builds
    .filter(
      (build) =>
        build.status === 'COMPLETED' && !REPORT_BUILD_TYPES.has(build.buildWorkflowType ?? ''),
    )
    .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  return latest?.buildWorkflowId ?? null;
}

async function readTest(
  context: BedrockContext,
  policyArn: string,
  testCaseId: string,
): Promise<PolicyTestDto> {
  const response = await context
    .bedrock()
    .send(new GetAutomatedReasoningPolicyTestCaseCommand({ policyArn, testCaseId }));
  return toTestDto(response.testCase);
}

async function readResult(
  context: BedrockContext,
  policyArn: string,
  buildWorkflowId: string,
  testCaseId: string,
): Promise<PolicyTestResultDto | null> {
  try {
    const { testResult } = await context.bedrock().send(
      new GetAutomatedReasoningPolicyTestResultCommand({
        policyArn,
        buildWorkflowId,
        testCaseId,
      }),
    );
    return testResult ? toResultDto(testResult) : null;
  } catch (error) {
    // A test that hasn't run on this build
    if (isNotFoundError(error)) return null;
    throw error;
  }
}

/** The policy's tests, oldest first, with their results on the latest completed build. */
export async function listPolicyTests(
  context: BedrockContext,
  policyId: string,
): Promise<PolicyTestsDto> {
  const policyArn = await resolvePolicyArn(context, policyId);
  const testCases: AutomatedReasoningPolicyTestCase[] = [];
  const pages = paginateListAutomatedReasoningPolicyTestCases(
    { client: context.bedrock() },
    { policyArn },
  );
  for await (const page of pages) testCases.push(...(page.testCases ?? []));
  const buildWorkflowId = await latestCompletedBuildId(context, policyArn);
  const tests = await Promise.all(
    testCases.map(toTestDto).map(async (test) => ({
      ...test,
      // ListAutomatedReasoningPolicyTestResults is a stub in the emulator
      result: buildWorkflowId
        ? await readResult(context, policyArn, buildWorkflowId, test.id)
        : null,
    })),
  );
  return {
    buildWorkflowId,
    tests: tests.sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? '')),
  };
}

export async function getPolicyTest(
  context: BedrockContext,
  policyId: string,
  testId: string,
): Promise<PolicyTestDto> {
  return readTest(context, await resolvePolicyArn(context, policyId), testId);
}

function toTestInput(settings: PolicyTestSettings) {
  return {
    queryContent: settings.input || undefined,
    guardContent: settings.output,
    expectedAggregatedFindingsResult: settings.expectedResult,
    confidenceThreshold: settings.confidenceThreshold,
  };
}

export async function createPolicyTest(
  context: BedrockContext,
  policyId: string,
  settings: PolicyTestSettings,
): Promise<PolicyTestDto> {
  const policyArn = await resolvePolicyArn(context, policyId);
  const { testCaseId = '' } = await context
    .bedrock()
    .send(
      new CreateAutomatedReasoningPolicyTestCaseCommand({ policyArn, ...toTestInput(settings) }),
    );
  return readBack('The test was created', () => readTest(context, policyArn, testCaseId));
}

/**
 * Bedrock replaces a test as a whole and clears what the request leaves out. The expected result
 * belongs to the texts, so the three are changed as one.
 */
export async function updatePolicyTest(
  context: BedrockContext,
  policyId: string,
  testId: string,
  { edited, loaded }: { edited: PolicyTestSettings; loaded?: PolicyTestSettings },
): Promise<void> {
  const policyArn = await resolvePolicyArn(context, policyId);
  const { testCase } = await context
    .bedrock()
    .send(new GetAutomatedReasoningPolicyTestCaseCommand({ policyArn, testCaseId: testId }));
  const current: PolicyTestSettings = {
    input: testCase?.queryContent || undefined,
    output: testCase?.guardContent ?? '',
    expectedResult: testCase?.expectedAggregatedFindingsResult,
    confidenceThreshold: testCase?.confidenceThreshold,
  };
  const settings = mergeEdit(
    'The test',
    { current, edited, loaded },
    { units: [['input', 'output', 'expectedResult']] },
  );
  await context.bedrock().send(
    new UpdateAutomatedReasoningPolicyTestCaseCommand({
      policyArn,
      testCaseId: testId,
      ...toTestInput(settings),
      lastUpdatedAt: testCase?.updatedAt,
    }),
  );
}

/** `updatedAt` is the test's as the page shows it; Bedrock refuses the delete of a changed one. */
export async function deletePolicyTest(
  context: BedrockContext,
  policyId: string,
  testId: string,
  updatedAt: string,
): Promise<void> {
  await context.bedrock().send(
    new DeleteAutomatedReasoningPolicyTestCaseCommand({
      policyArn: await resolvePolicyArn(context, policyId),
      testCaseId: testId,
      lastUpdatedAt: new Date(updatedAt),
    }),
  );
}

/** Runs the given tests on a completed build, all of the policy's without `testIds`. */
export async function runPolicyTests(
  context: BedrockContext,
  policyId: string,
  { buildWorkflowId, testIds }: { buildWorkflowId: string; testIds?: string[] },
): Promise<void> {
  await context.bedrock().send(
    new StartAutomatedReasoningPolicyTestWorkflowCommand({
      policyArn: await resolvePolicyArn(context, policyId),
      buildWorkflowId,
      testCaseIds: testIds,
    }),
  );
}
