import {
  type BatchEvaluationSummary,
  DeleteBatchEvaluationCommand,
  type EvaluationJobResults,
  GetBatchEvaluationCommand,
  type GetBatchEvaluationResponse,
  ListBatchEvaluationsCommand,
  StartBatchEvaluationCommand,
  StopBatchEvaluationCommand,
} from '@aws-sdk/client-bedrock-agentcore';
import type { AgentCoreContext } from '../agentcore-context.js';
import { listOf, nonEmpty, toIsoString } from './identity-memory-format.js';

/** The built-in evaluators of AgentCore Evaluations, for the evaluator picker. */
export const BUILTIN_EVALUATOR_IDS = [
  'Builtin.Correctness',
  'Builtin.Faithfulness',
  'Builtin.Helpfulness',
  'Builtin.ResponseRelevance',
  'Builtin.Conciseness',
  'Builtin.Coherence',
  'Builtin.InstructionFollowing',
  'Builtin.Refusal',
  'Builtin.GoalSuccessRate',
  'Builtin.ToolSelectionAccuracy',
  'Builtin.ToolParameterAccuracy',
  'Builtin.Harmfulness',
  'Builtin.Stereotyping',
] as const;

export interface BatchEvaluationDataSourceDto {
  serviceNames: string[];
  logGroupNames: string[];
  logGroupNamePrefixes: string[];
  sessionIds: string[];
}

export interface EvaluatorResultDto {
  evaluatorId: string;
  averageScore: number | null;
  totalEvaluated: number | null;
  totalFailed: number | null;
}

export interface BatchEvaluationResultsDto {
  sessionsCompleted: number | null;
  sessionsInProgress: number | null;
  sessionsFailed: number | null;
  sessionsIgnored: number | null;
  totalSessions: number | null;
  evaluators: EvaluatorResultDto[];
}

export interface BatchEvaluationDto {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  status: string | null;
  evaluatorIds: string[];
  /** Only Get returns it; the list leaves it out. */
  dataSource: BatchEvaluationDataSourceDto | null;
  results: BatchEvaluationResultsDto | null;
  errorDetails: string[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface StartBatchEvaluationInput {
  name: string;
  description?: string;
  evaluatorIds?: string[];
  serviceNames: string[];
  logGroupNames?: string[];
  logGroupNamePrefixes?: string[];
  sessionIds?: string[];
}

type BatchEvaluationShape = BatchEvaluationSummary | GetBatchEvaluationResponse;

function toResultsDto(results: EvaluationJobResults | undefined): BatchEvaluationResultsDto | null {
  if (!results) return null;
  return {
    sessionsCompleted: results.numberOfSessionsCompleted ?? null,
    sessionsInProgress: results.numberOfSessionsInProgress ?? null,
    sessionsFailed: results.numberOfSessionsFailed ?? null,
    sessionsIgnored: results.numberOfSessionsIgnored ?? null,
    totalSessions: results.totalNumberOfSessions ?? null,
    evaluators: listOf(results.evaluatorSummaries).map((summary) => ({
      evaluatorId: summary.evaluatorId ?? '',
      averageScore: summary.statistics?.averageScore ?? null,
      totalEvaluated: summary.totalEvaluated ?? null,
      totalFailed: summary.totalFailed ?? null,
    })),
  };
}

function toDataSourceDto(evaluation: BatchEvaluationShape): BatchEvaluationDataSourceDto | null {
  const logs =
    'dataSourceConfig' in evaluation ? evaluation.dataSourceConfig?.cloudWatchLogs : null;
  if (!logs) return null;
  return {
    serviceNames: listOf(logs.serviceNames),
    logGroupNames: listOf(logs.logGroupNames),
    logGroupNamePrefixes: listOf(logs.logGroupNamePrefixes),
    sessionIds: listOf(logs.filterConfig?.sessionIds),
  };
}

export function toBatchEvaluationDto(evaluation: BatchEvaluationShape): BatchEvaluationDto {
  return {
    id: evaluation.batchEvaluationId ?? '',
    arn: evaluation.batchEvaluationArn ?? '',
    name: evaluation.batchEvaluationName ?? '',
    description: evaluation.description ?? null,
    status: evaluation.status ?? null,
    evaluatorIds: listOf(evaluation.evaluators).map((evaluator) => evaluator.evaluatorId ?? ''),
    dataSource: toDataSourceDto(evaluation),
    results: toResultsDto(evaluation.evaluationResults),
    errorDetails: listOf(evaluation.errorDetails),
    createdAt: toIsoString(evaluation.createdAt),
    updatedAt: toIsoString(evaluation.updatedAt),
  };
}

export async function listBatchEvaluations(
  context: AgentCoreContext,
): Promise<BatchEvaluationDto[]> {
  const evaluations: BatchEvaluationDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.data().send(new ListBatchEvaluationsCommand({ nextToken }));
    evaluations.push(...listOf(response.batchEvaluations).map(toBatchEvaluationDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return evaluations;
}

export async function getBatchEvaluation(
  context: AgentCoreContext,
  batchEvaluationId: string,
): Promise<BatchEvaluationDto> {
  const response = await context.data().send(new GetBatchEvaluationCommand({ batchEvaluationId }));
  return toBatchEvaluationDto(response);
}

/** Answers with the evaluation as Get reads it (PENDING, with its data source). */
export async function startBatchEvaluation(
  context: AgentCoreContext,
  input: StartBatchEvaluationInput,
): Promise<BatchEvaluationDto> {
  const sessionIds = nonEmpty(input.sessionIds);
  const response = await context.data().send(
    new StartBatchEvaluationCommand({
      batchEvaluationName: input.name,
      description: input.description || undefined,
      evaluators: nonEmpty(input.evaluatorIds?.map((evaluatorId) => ({ evaluatorId }))),
      dataSourceConfig: {
        cloudWatchLogs: {
          serviceNames: input.serviceNames,
          logGroupNames: nonEmpty(input.logGroupNames),
          logGroupNamePrefixes: nonEmpty(input.logGroupNamePrefixes),
          filterConfig: sessionIds ? { sessionIds } : undefined,
        },
      },
    }),
  );
  return getBatchEvaluation(context, response.batchEvaluationId ?? '');
}

/** A finished evaluation answers 409. */
export async function stopBatchEvaluation(
  context: AgentCoreContext,
  batchEvaluationId: string,
): Promise<void> {
  await context.data().send(new StopBatchEvaluationCommand({ batchEvaluationId }));
}

/** Only a COMPLETED, COMPLETED_WITH_ERRORS, FAILED or STOPPED evaluation can be deleted (else 409). */
export async function deleteBatchEvaluation(
  context: AgentCoreContext,
  batchEvaluationId: string,
): Promise<void> {
  await context.data().send(new DeleteBatchEvaluationCommand({ batchEvaluationId }));
}
