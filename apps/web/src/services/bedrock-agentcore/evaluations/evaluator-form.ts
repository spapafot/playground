import { changedFields } from '../../../utils/changed-fields';
import { another, named, type Rebased, rebaseForm } from '../components/rebase-form';
import { formatLevel } from './evaluations-format';
import type {
  CreateEvaluatorInput,
  Evaluator,
  EvaluatorLambda,
  EvaluatorLevel,
  JudgeInput,
  RatingScaleType,
  UpdateEvaluatorInput,
} from './evaluations-types';

// The emulator's rules (docs/screens/agentcore-identity-memory.md "Emulator behaviour")
const NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/;
const FUNCTION_ARN_PATTERN = /^arn:aws(-[^:]+)?:lambda:[a-z0-9-]+:[0-9]{12}:function:.+$/;
const WHOLE_NUMBER_PATTERN = /^[1-9][0-9]*$/;
const DECIMAL_PATTERN = /^[0-9]+(\.[0-9]+)?$/;
export const MAX_DESCRIPTION_LENGTH = 200;
const MAX_LABEL_LENGTH = 100;
const MAX_TIMEOUT_SECONDS = 300;

export const NAME_CONSTRAINT =
  'Start with a letter. Up to 48 letters, numbers and underscores (_).';

const SESSION_PLACEHOLDERS = [
  '{context}',
  '{available_tools}',
  '{actual_tool_trajectory}',
  '{expected_tool_trajectory}',
  '{assertions}',
];
const TURN_PLACEHOLDERS = ['{user_message}', '{assistant_turn}'];

/** The service puts the data of the evaluated agent in their place. */
export function placeholdersOf(level: EvaluatorLevel): readonly string[] {
  return level === 'SESSION'
    ? SESSION_PLACEHOLDERS
    : [...TURN_PLACEHOLDERS, ...SESSION_PLACEHOLDERS];
}

export type EvaluatorKind = 'JUDGE' | 'LAMBDA';

export const KIND_LABELS: Record<EvaluatorKind, string> = {
  JUDGE: 'LLM as a judge',
  LAMBDA: 'Code-based',
};

export interface RatingLevelRow {
  value: string;
  label: string;
  definition: string;
}

export interface EvaluatorFormValues {
  name: string;
  description: string;
  level: EvaluatorLevel;
  kind: EvaluatorKind;
  instructions: string;
  modelId: string;
  maxTokens: string;
  temperature: string;
  topP: string;
  scaleType: RatingScaleType;
  ratingLevels: RatingLevelRow[];
  functionArn: string;
  /** In seconds. */
  timeout: string;
}

export interface RatingLevelErrors {
  value?: string;
  label?: string;
}

type TextField = Exclude<
  keyof EvaluatorFormValues,
  'level' | 'kind' | 'scaleType' | 'ratingLevels'
>;

export type EvaluatorFormErrors = Partial<Record<TextField, string>> & {
  ratingLevels?: RatingLevelErrors[];
  /** About the scale as a whole. */
  scale?: string;
};

export const EMPTY_RATING_LEVEL: RatingLevelRow = { value: '', label: '', definition: '' };

export const EMPTY_EVALUATOR_FORM: EvaluatorFormValues = {
  name: '',
  description: '',
  level: 'TRACE',
  kind: 'JUDGE',
  instructions: '',
  modelId: '',
  maxTokens: '',
  temperature: '',
  topP: '',
  scaleType: 'NUMERICAL',
  ratingLevels: [EMPTY_RATING_LEVEL, EMPTY_RATING_LEVEL],
  functionArn: '',
  timeout: '',
};

function optionalNumber(text: string): number | null {
  return text.trim() ? Number(text) : null;
}

function numberText(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

function fractionError(text: string): string | undefined {
  if (!text.trim()) return undefined;
  const isValid = DECIMAL_PATTERN.test(text.trim()) && Number(text) <= 1;
  return isValid ? undefined : 'Enter a number from 0 to 1.';
}

function instructionsError({ instructions, level }: EvaluatorFormValues): string | undefined {
  if (!instructions.trim()) return 'Enter the instructions.';
  return placeholdersOf(level).some((placeholder) => instructions.includes(placeholder))
    ? undefined
    : 'Use at least one of the placeholders of this level.';
}

function timeoutError(text: string): string | undefined {
  if (!text.trim()) return undefined;
  const isValid = WHOLE_NUMBER_PATTERN.test(text.trim()) && Number(text) <= MAX_TIMEOUT_SECONDS;
  return isValid ? undefined : 'Enter a whole number from 1 to 300.';
}

function ratingLevelErrors(row: RatingLevelRow, type: RatingScaleType): RatingLevelErrors {
  const errors: RatingLevelErrors = {};
  if (!row.label.trim()) errors.label = 'Enter a label.';
  else if (row.label.length > MAX_LABEL_LENGTH) errors.label = 'Use up to 100 characters.';
  if (type === 'NUMERICAL' && !DECIMAL_PATTERN.test(row.value.trim())) {
    errors.value = 'Enter a number from 0.';
  }
  return errors;
}

function judgeErrors(values: EvaluatorFormValues): EvaluatorFormErrors {
  const { maxTokens, ratingLevels, scaleType } = values;
  const isWholeNumber = WHOLE_NUMBER_PATTERN.test(maxTokens.trim());
  return {
    instructions: instructionsError(values),
    modelId: values.modelId.trim() ? undefined : 'Choose or enter a model.',
    maxTokens: maxTokens.trim() && !isWholeNumber ? 'Enter a whole number from 1.' : undefined,
    temperature: fractionError(values.temperature),
    topP: fractionError(values.topP),
    ratingLevels: ratingLevels.map((row) => ratingLevelErrors(row, scaleType)),
    scale: ratingLevels.length === 0 ? 'Add at least one level.' : undefined,
  };
}

function lambdaErrors({ functionArn, timeout }: EvaluatorFormValues): EvaluatorFormErrors {
  return {
    functionArn: FUNCTION_ARN_PATTERN.test(functionArn.trim())
      ? undefined
      : 'Enter the ARN of a Lambda function.',
    timeout: timeoutError(timeout),
  };
}

export function validateEvaluatorForm(values: EvaluatorFormValues): EvaluatorFormErrors {
  let name: string | undefined;
  if (!values.name) name = 'Enter a name.';
  else if (!NAME_PATTERN.test(values.name)) name = NAME_CONSTRAINT;
  return {
    name,
    description:
      values.description.length > MAX_DESCRIPTION_LENGTH ? 'Use up to 200 characters.' : undefined,
    ...(values.kind === 'JUDGE' ? judgeErrors(values) : lambdaErrors(values)),
  };
}

export function hasEvaluatorErrors({ ratingLevels = [], ...errors }: EvaluatorFormErrors): boolean {
  return (
    Object.values(errors).some(Boolean) ||
    ratingLevels.some(({ value, label }) => Boolean(value ?? label))
  );
}

function toJudge(values: EvaluatorFormValues): JudgeInput {
  const isNumerical = values.scaleType === 'NUMERICAL';
  return {
    instructions: values.instructions,
    modelId: values.modelId.trim(),
    maxTokens: optionalNumber(values.maxTokens),
    temperature: optionalNumber(values.temperature),
    topP: optionalNumber(values.topP),
    ratingScale: {
      type: values.scaleType,
      levels: values.ratingLevels.map(({ value, label, definition }) => ({
        label,
        definition,
        ...(isNumerical ? { value: Number(value) } : {}),
      })),
    },
  };
}

function toLambda({ functionArn, timeout }: EvaluatorFormValues): EvaluatorLambda {
  return { functionArn: functionArn.trim(), timeoutSeconds: optionalNumber(timeout) };
}

export function toCreateEvaluatorInput(values: EvaluatorFormValues): CreateEvaluatorInput {
  return {
    name: values.name,
    ...(values.description ? { description: values.description } : {}),
    level: values.level,
    ...(values.kind === 'JUDGE' ? { judge: toJudge(values) } : { lambda: toLambda(values) }),
  };
}

export function evaluatorFormValues(evaluator: Evaluator): EvaluatorFormValues {
  const { judge, lambda } = evaluator;
  return {
    name: evaluator.name,
    description: evaluator.description ?? '',
    level: (evaluator.level ?? EMPTY_EVALUATOR_FORM.level) as EvaluatorLevel,
    kind: lambda ? 'LAMBDA' : 'JUDGE',
    instructions: judge?.instructions ?? '',
    modelId: judge?.modelId ?? '',
    maxTokens: numberText(judge?.maxTokens),
    temperature: numberText(judge?.temperature),
    topP: numberText(judge?.topP),
    scaleType: judge?.ratingScale?.type ?? 'NUMERICAL',
    ratingLevels: (judge?.ratingScale?.levels ?? []).map(({ label, definition, value }) => ({
      value: numberText(value),
      label,
      definition,
    })),
    functionArn: lambda?.functionArn ?? '',
    timeout: numberText(lambda?.timeoutSeconds),
  };
}

/** Null when the user changed nothing. */
export function evaluatorChanges(
  opened: Evaluator,
  values: EvaluatorFormValues,
): UpdateEvaluatorInput | null {
  const openedValues = evaluatorFormValues(opened);
  const { description, level } = changedFields(openedValues, values);
  const isJudge = values.kind === 'JUDGE';
  const judge = isJudge ? changedFields(toJudge(openedValues), toJudge(values)) : {};
  const lambda = isJudge ? {} : changedFields(toLambda(openedValues), toLambda(values));
  const changes = {
    ...(description === undefined ? {} : { description }),
    ...(level === undefined ? {} : { level }),
    ...(Object.keys(judge).length > 0 ? { judge } : {}),
    ...(Object.keys(lambda).length > 0 ? { lambda } : {}),
  };
  if (Object.keys(changes).length === 0) return null;
  return { ...changes, loaded: { updatedAt: opened.updatedAt } };
}

/** Checks only what the user changed: a stored setting that stays as it is goes nowhere. */
export function validateEvaluatorChanges(
  opened: Evaluator,
  values: EvaluatorFormValues,
): EvaluatorFormErrors {
  const errors = validateEvaluatorForm(values);
  const changed = changedFields(evaluatorFormValues(opened), values);
  const hasNewScale = 'scaleType' in changed || 'ratingLevels' in changed;
  const { ratingLevels, scale, ...fieldErrors } = errors;
  return {
    ...Object.fromEntries(
      Object.entries(fieldErrors).filter(
        // Another level takes other placeholders
        ([field]) => field in changed || (field === 'instructions' && 'level' in changed),
      ),
    ),
    ...(hasNewScale ? { ratingLevels, scale } : {}),
    ...(changed.description === ''
      ? { description: 'The service cannot remove a description. Enter another one.' }
      : {}),
  };
}

function ratingLevelText({ value, label }: RatingLevelRow): string {
  return value ? `${value} ${label}` : label;
}

/** The user's changes on top of an evaluator that was changed elsewhere meanwhile. */
export function rebaseEvaluatorValues(
  opened: Evaluator,
  values: EvaluatorFormValues,
  stored: Evaluator,
): Rebased<EvaluatorFormValues> {
  return rebaseForm(
    evaluatorFormValues(opened),
    values,
    evaluatorFormValues(stored),
    {
      description: another('description'),
      level: (level) => `Evaluation level ${formatLevel(level)}`,
      kind: (kind) => `Evaluator type ${KIND_LABELS[kind]}`,
      instructions: another('text in the instructions'),
      modelId: named('Model'),
      maxTokens: named('Maximum tokens'),
      temperature: named('Temperature'),
      topP: named('Top P'),
      ratingLevels: (levels) => named('Rating levels')(levels.map(ratingLevelText)),
      functionArn: named('Lambda function'),
      timeout: named('Timeout'),
    },
    [
      // The levels of a scale have a number or not
      { kind: 'scaleType', fields: ['ratingLevels'] },
      {
        kind: 'kind',
        fields: [
          'instructions',
          'modelId',
          'maxTokens',
          'temperature',
          'topP',
          'scaleType',
          'ratingLevels',
          'functionArn',
          'timeout',
        ],
      },
    ],
  );
}
