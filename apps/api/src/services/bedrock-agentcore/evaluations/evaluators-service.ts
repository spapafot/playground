import {
  type BedrockEvaluatorModelConfig,
  CreateEvaluatorCommand,
  DeleteEvaluatorCommand,
  type EvaluatorConfig,
  type EvaluatorLevel,
  type EvaluatorModelConfig,
  type EvaluatorSummary,
  GetEvaluatorCommand,
  type InferenceConfiguration,
  type LambdaEvaluatorConfig,
  ListEvaluatorsCommand,
  type LlmAsAJudgeEvaluatorConfig,
  type RatingScale,
  UpdateEvaluatorCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { AgentCoreContext } from '../agentcore-context.js';
import { listOf, toIsoString } from '../identity-memory/identity-memory-format.js';
import { type TagMap, tagsOrNone } from '../shared/tags-service.js';

export const EVALUATOR_LEVELS = ['SESSION', 'TRACE', 'TOOL_CALL'] as const;
export const RATING_SCALE_TYPES = ['NUMERICAL', 'CATEGORICAL'] as const;
type RatingScaleType = (typeof RATING_SCALE_TYPES)[number];

export interface EvaluatorSummaryDto {
  id: string;
  arn: string;
  name: string;
  /** "Builtin", "Custom" or another EvaluatorType of the service. */
  type: string | null;
  description: string | null;
  level: string | null;
  status: string | null;
  /** True for a built-in one, and while an enabled evaluation configuration uses it. */
  isLocked: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface RatingLevel {
  label: string;
  definition: string;
  /** Only on a numerical scale. */
  value?: number;
}

export interface RatingScaleDto {
  type: RatingScaleType;
  levels: RatingLevel[];
}

export interface JudgeDto {
  instructions: string;
  /** Null for a model that is not one of Amazon Bedrock. */
  modelId: string | null;
  maxTokens: number | null;
  temperature: number | null;
  topP: number | null;
  /** Null for a scale of another kind, such as one with several dimensions. */
  ratingScale: RatingScaleDto | null;
  /** Settings without a field of their own, by their SDK name. */
  otherSettings: string[];
}

export interface EvaluatorLambdaDto {
  functionArn: string;
  timeoutSeconds: number | null;
}

/** One of `judge` and `lambda` is set, or none of them for an evaluator of another kind. */
export interface EvaluatorDto extends EvaluatorSummaryDto {
  judge: JudgeDto | null;
  lambda: EvaluatorLambdaDto | null;
}

/** Null removes an optional setting; a missing one stays as it is. */
export interface JudgeChanges {
  instructions?: string;
  modelId?: string;
  maxTokens?: number | null;
  temperature?: number | null;
  topP?: number | null;
  ratingScale?: RatingScaleDto;
}

export interface LambdaChanges {
  functionArn?: string;
  timeoutSeconds?: number | null;
}

export interface CreateEvaluatorInput {
  name: string;
  description?: string;
  level: EvaluatorLevel;
  judge?: JudgeChanges;
  lambda?: LambdaChanges;
  tags?: TagMap;
}

export interface UpdateEvaluatorInput {
  description?: string;
  level?: EvaluatorLevel;
  judge?: JudgeChanges;
  lambda?: LambdaChanges;
  /** From the evaluator that the page was opened with. Every save gives it a new date. */
  loaded?: { updatedAt: string | null };
}

const INFERENCE_KEYS = ['maxTokens', 'temperature', 'topP'] as const;

function bedrockModel(config: EvaluatorModelConfig | undefined) {
  return config?.bedrockEvaluatorModelConfig;
}

function judgeConfig(config: EvaluatorConfig | undefined): LlmAsAJudgeEvaluatorConfig | undefined {
  return config?.llmAsAJudge;
}

function lambdaConfig(config: EvaluatorConfig | undefined): LambdaEvaluatorConfig | undefined {
  return config?.codeBased?.lambdaConfig;
}

function toRatingScaleDto(scale: RatingScale | undefined): RatingScaleDto | null {
  if (scale?.numerical) {
    return {
      type: 'NUMERICAL',
      levels: scale.numerical.map(({ label, definition, value }) => ({
        label: label ?? '',
        definition: definition ?? '',
        value: value ?? 0,
      })),
    };
  }
  if (scale?.categorical) {
    return {
      type: 'CATEGORICAL',
      levels: scale.categorical.map(({ label, definition }) => ({
        label: label ?? '',
        definition: definition ?? '',
      })),
    };
  }
  return null;
}

function toJudgeDto(judge: LlmAsAJudgeEvaluatorConfig): JudgeDto {
  const model: Partial<BedrockEvaluatorModelConfig> = bedrockModel(judge.modelConfig) ?? {};
  const { modelId, inferenceConfig = {}, ...otherModelSettings } = model;
  const { maxTokens, temperature, topP, ...otherInferenceSettings } = inferenceConfig;
  return {
    instructions: judge.instructions ?? '',
    modelId: modelId ?? null,
    maxTokens: maxTokens ?? null,
    temperature: temperature ?? null,
    topP: topP ?? null,
    ratingScale: toRatingScaleDto(judge.ratingScale),
    otherSettings: Object.entries({ ...otherModelSettings, ...otherInferenceSettings })
      .filter(([, value]) => value !== undefined)
      .map(([key]) => key),
  };
}

function toSummaryDto(evaluator: EvaluatorSummary): EvaluatorSummaryDto {
  return {
    id: evaluator.evaluatorId ?? '',
    arn: evaluator.evaluatorArn ?? '',
    name: evaluator.evaluatorName ?? '',
    type: evaluator.evaluatorType ?? null,
    description: evaluator.description ?? null,
    level: evaluator.level ?? null,
    status: evaluator.status ?? null,
    isLocked: evaluator.lockedForModification ?? false,
    createdAt: toIsoString(evaluator.createdAt),
    updatedAt: toIsoString(evaluator.updatedAt),
  };
}

/** The settings as numbers: null removes one, and none at all leaves the object out. */
function toInferenceConfig(
  stored: InferenceConfiguration | undefined,
  changes: JudgeChanges,
): InferenceConfiguration | undefined {
  const config: InferenceConfiguration = { ...stored };
  for (const key of INFERENCE_KEYS) {
    const value = changes[key];
    if (value === null) delete config[key];
    else if (value !== undefined) config[key] = value;
  }
  return Object.keys(config).length > 0 ? config : undefined;
}

function toRatingScale({ type, levels }: RatingScaleDto): RatingScale {
  if (type === 'NUMERICAL') {
    return {
      numerical: levels.map(({ label, definition, value }) => ({ label, definition, value })),
    };
  }
  return { categorical: levels.map(({ label, definition }) => ({ label, definition })) };
}

/** The changes on top of the stored judge, with the settings that no form shows. */
function toJudgeConfig(
  stored: LlmAsAJudgeEvaluatorConfig | undefined,
  changes: JudgeChanges,
): LlmAsAJudgeEvaluatorConfig {
  const { instructions, modelId, ratingScale } = changes;
  const hasModelChange =
    modelId !== undefined || INFERENCE_KEYS.some((key) => changes[key] !== undefined);
  const model = bedrockModel(stored?.modelConfig);
  return {
    instructions: instructions ?? stored?.instructions,
    ratingScale: ratingScale ? toRatingScale(ratingScale) : stored?.ratingScale,
    modelConfig: hasModelChange
      ? {
          bedrockEvaluatorModelConfig: {
            ...model,
            modelId: modelId ?? model?.modelId,
            inferenceConfig: toInferenceConfig(model?.inferenceConfig, changes),
          },
        }
      : stored?.modelConfig,
  };
}

function toLambdaConfig(
  stored: LambdaEvaluatorConfig | undefined,
  { functionArn, timeoutSeconds }: LambdaChanges,
): LambdaEvaluatorConfig {
  return {
    ...stored,
    lambdaArn: functionArn ?? stored?.lambdaArn,
    lambdaTimeoutInSeconds:
      timeoutSeconds === undefined ? stored?.lambdaTimeoutInSeconds : (timeoutSeconds ?? undefined),
  };
}

/** Undefined without a change: UpdateEvaluator then keeps the configuration. */
function toEvaluatorConfig(
  stored: EvaluatorConfig | undefined,
  { judge, lambda }: Pick<UpdateEvaluatorInput, 'judge' | 'lambda'>,
): EvaluatorConfig | undefined {
  if (judge) return { llmAsAJudge: toJudgeConfig(judgeConfig(stored), judge) };
  if (lambda) {
    return { codeBased: { lambdaConfig: toLambdaConfig(lambdaConfig(stored), lambda) } };
  }
  return undefined;
}

/** The built-in evaluators and those of the user. */
export async function listEvaluators(context: AgentCoreContext): Promise<EvaluatorSummaryDto[]> {
  const evaluators: EvaluatorSummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.control().send(new ListEvaluatorsCommand({ nextToken }));
    evaluators.push(...listOf(response.evaluators).map(toSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return evaluators;
}

export async function getEvaluator(context: AgentCoreContext, id: string): Promise<EvaluatorDto> {
  const response = await context.control().send(new GetEvaluatorCommand({ evaluatorId: id }));
  const judge = judgeConfig(response.evaluatorConfig);
  const lambda = lambdaConfig(response.evaluatorConfig);
  return {
    // Get types the kind of evaluator as optional, List does not
    ...toSummaryDto({ ...response, evaluatorType: response.evaluatorType }),
    judge: judge ? toJudgeDto(judge) : null,
    lambda: lambda
      ? {
          functionArn: lambda.lambdaArn ?? '',
          timeoutSeconds: lambda.lambdaTimeoutInSeconds ?? null,
        }
      : null,
  };
}

export async function createEvaluator(
  context: AgentCoreContext,
  input: CreateEvaluatorInput,
): Promise<EvaluatorDto> {
  const { evaluatorId = '' } = await context.control().send(
    new CreateEvaluatorCommand({
      evaluatorName: input.name,
      description: input.description,
      level: input.level,
      evaluatorConfig: toEvaluatorConfig(undefined, input),
      tags: tagsOrNone(input.tags),
    }),
  );
  return getEvaluator(context, evaluatorId);
}

/** UpdateEvaluator keeps what it is not sent, but it takes the configuration only as a whole. */
export async function updateEvaluator(
  context: AgentCoreContext,
  id: string,
  input: UpdateEvaluatorInput,
): Promise<EvaluatorDto> {
  const current = await context.control().send(new GetEvaluatorCommand({ evaluatorId: id }));
  assertLoadedState(`Evaluator ${current.evaluatorName}`, input.loaded, {
    updatedAt: toIsoString(current.updatedAt),
  });
  await context.control().send(
    new UpdateEvaluatorCommand({
      evaluatorId: id,
      description: input.description,
      level: input.level,
      evaluatorConfig: toEvaluatorConfig(current.evaluatorConfig, input),
    }),
  );
  return getEvaluator(context, id);
}

export async function deleteEvaluator(context: AgentCoreContext, id: string): Promise<void> {
  await context.control().send(new DeleteEvaluatorCommand({ evaluatorId: id }));
}
