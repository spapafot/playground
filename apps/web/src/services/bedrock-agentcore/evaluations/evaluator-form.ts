import { changedFields, isSameValue } from '../../../utils/changed-fields';
import { type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import { errorsOfEdits, storedStates } from '../components/stored-values';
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
/** What the service waits when nothing is set. */
export const DEFAULT_TIMEOUT = '60';
// The console's limits
export const MAX_INSTRUCTIONS_LENGTH = 5000;
export const MAX_RATING_LEVELS = 10;
export const EVALUATOR_NAME_PREFIX = 'evaluator_quick_start_';
const DESCRIPTION_REMOVED = 'The service cannot remove a description. Enter another one.';

export const NAME_CONSTRAINT =
  'Must start with a letter (a-z, A-Z) and contain only letters, numbers, and underscores. Maximum 48 characters.';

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
  JUDGE: 'Custom prompt',
  LAMBDA: 'Custom code',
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

/** The service stores longer instructions than the form takes; one of those is no mistake. */
function instructionsError(
  { instructions, level }: EvaluatorFormValues,
  storedInstructions: readonly string[],
): string | undefined {
  if (!instructions.trim()) return 'Enter the instruction.';
  const isStored = storedInstructions.includes(instructions);
  if (instructions.length > MAX_INSTRUCTIONS_LENGTH && !isStored) {
    return `Use up to ${MAX_INSTRUCTIONS_LENGTH} characters.`;
  }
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

/** What the evaluator has already. It is not checked again. */
interface StoredSettings {
  levels: readonly RatingLevelRow[];
  instructions: readonly string[];
}

const NOTHING_STORED: StoredSettings = { levels: [], instructions: [] };

function judgeErrors(values: EvaluatorFormValues, stored: StoredSettings): EvaluatorFormErrors {
  const { maxTokens, ratingLevels, scaleType } = values;
  const isStored = (row: RatingLevelRow) => stored.levels.some((level) => isSameValue(level, row));
  const isWholeNumber = WHOLE_NUMBER_PATTERN.test(maxTokens.trim());
  return {
    instructions: instructionsError(values, stored.instructions),
    modelId: values.modelId.trim() ? undefined : 'Choose or enter a model.',
    maxTokens: maxTokens.trim() && !isWholeNumber ? 'Enter a whole number from 1.' : undefined,
    temperature: fractionError(values.temperature),
    topP: fractionError(values.topP),
    ratingLevels: ratingLevels.map((row) =>
      isStored(row) ? {} : ratingLevelErrors(row, scaleType),
    ),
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

export function validateEvaluatorForm(
  values: EvaluatorFormValues,
  stored: StoredSettings = NOTHING_STORED,
): EvaluatorFormErrors {
  let name: string | undefined;
  if (!values.name) name = 'Enter a name.';
  else if (!NAME_PATTERN.test(values.name)) name = NAME_CONSTRAINT;
  return {
    name,
    description:
      values.description.length > MAX_DESCRIPTION_LENGTH ? 'Use up to 200 characters.' : undefined,
    ...(values.kind === 'JUDGE' ? judgeErrors(values, stored) : lambdaErrors(values)),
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
    kind: kindOf(evaluator),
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

function kindOf({ lambda }: Evaluator): EvaluatorKind {
  return lambda ? 'LAMBDA' : 'JUDGE';
}

/** Null when the user changed nothing. */
export function evaluatorChanges(
  opened: Evaluator,
  values: EvaluatorFormValues,
): UpdateEvaluatorInput | null {
  const openedValues = evaluatorFormValues(opened);
  const { description, level } = changedFields(openedValues, values);
  const isJudge = values.kind === 'JUDGE';
  // An evaluator that became one of the other kind elsewhere needs every setting of this one
  const isOtherKind = values.kind !== openedValues.kind;
  const [judgeInput, lambdaInput] = [toJudge(values), toLambda(values)];
  const judgeChanges = isOtherKind ? judgeInput : changedFields(toJudge(openedValues), judgeInput);
  const lambdaChanges = isOtherKind
    ? lambdaInput
    : changedFields(toLambda(openedValues), lambdaInput);
  const judge = isJudge ? judgeChanges : {};
  const lambda = isJudge ? {} : lambdaChanges;
  const changes = {
    ...(description === undefined ? {} : { description }),
    ...(level === undefined ? {} : { level }),
    ...(Object.keys(judge).length > 0 ? { judge } : {}),
    ...(Object.keys(lambda).length > 0 ? { lambda } : {}),
  };
  if (Object.keys(changes).length === 0) return null;
  return { ...changes, loaded: { updatedAt: opened.updatedAt } };
}

/** The levels of a scale have a number or not. */
const SCALE_FIELDS = ['scaleType', 'ratingLevels'] as const;

/**
 * A value that was stored when the form was `firstOpened`, or is now (`opened`), blocks nothing.
 * An evaluator that became one of the other kind elsewhere gets every setting of the form, so what
 * is stored now counts only for an evaluator of the same kind.
 */
export function validateEvaluatorChanges(
  values: EvaluatorFormValues,
  firstOpened: EvaluatorFormValues,
  opened = firstOpened,
): EvaluatorFormErrors {
  const stored = storedStates(firstOpened, opened);
  const ofSameKind = stored.filter(({ kind }) => kind === values.kind);
  const levels = ofSameKind
    .filter(({ scaleType }) => scaleType === values.scaleType)
    .flatMap(({ ratingLevels }) => ratingLevels);
  const instructions = ofSameKind.map((state) => state.instructions);
  const { description, ...settings } = validateEvaluatorForm(values, { levels, instructions });
  return {
    ...errorsOfEdits(
      { description: values.description ? description : DESCRIPTION_REMOVED },
      values,
      stored,
    ),
    ...errorsOfEdits<EvaluatorFormErrors, EvaluatorFormValues>(
      { ...settings, name: undefined },
      values,
      ofSameKind,
      {
        // Another level takes other placeholders
        instructions: ['instructions', 'level'],
        ratingLevels: SCALE_FIELDS,
        scale: SCALE_FIELDS,
      },
    ),
  };
}

const JUDGE_FIELDS = [
  'instructions',
  'modelId',
  'maxTokens',
  'temperature',
  'topP',
  ...SCALE_FIELDS,
] as const;
const LAMBDA_FIELDS = ['functionArn', 'timeout'] as const;

/**
 * The user's changes in an evaluator that was changed elsewhere meanwhile. A change of the judge
 * or the function stays in one piece when the evaluator became one of the other kind.
 */
export function reapplyEvaluatorEdits(
  opened: EvaluatorFormValues,
  current: EvaluatorFormValues,
  reopened: EvaluatorFormValues,
): EvaluatorFormValues {
  const isOtherKind = reopened.kind !== current.kind;
  return reapplyFields(opened, current, reopened, [
    SCALE_FIELDS,
    ...(isOtherKind ? [['kind', ...JUDGE_FIELDS, ...LAMBDA_FIELDS] as const] : []),
  ]);
}

function ratingLevelText({ value, label }: RatingLevelRow): string {
  return value ? `${value} ${label}` : label;
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeEvaluator(values: EvaluatorFormValues): FieldTexts {
  const isJudge = values.kind === 'JUDGE';
  const ofJudge = (text: string) => (isJudge ? text : '');
  const ofLambda = (text: string) => (isJudge ? '' : text);
  return {
    Description: values.description,
    'Evaluation level': formatLevel(values.level),
    'Custom evaluator definition': KIND_LABELS[values.kind],
    Instruction: ofJudge(values.instructions),
    Model: ofJudge(values.modelId),
    'Max. output tokens': ofJudge(values.maxTokens),
    Temperature: ofJudge(values.temperature),
    'Top P': ofJudge(values.topP),
    'Scale definitions': ofJudge(values.ratingLevels.map(ratingLevelText).join(', ')),
    'Lambda ARN': ofLambda(values.functionArn),
    'Lambda runtime timeout': ofLambda(values.timeout),
  };
}
