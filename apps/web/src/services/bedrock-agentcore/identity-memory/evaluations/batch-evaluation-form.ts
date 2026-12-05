import { parseLines } from '../identity-memory-format';
import type { StartBatchEvaluationInput } from '../identity-memory-types';

// The emulator's rules (docs/screens/agentcore-identity-memory.md "Emulator behaviour")
const NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/;
const LOG_GROUP_PATTERN = /^[.\-_/#A-Za-z0-9]+$/;
export const MAX_DESCRIPTION_LENGTH = 200;
export const MAX_EVALUATORS = 10;

export const NAME_CONSTRAINT =
  'Start with a letter. Up to 48 letters, numbers and underscores (_).';
export const EVALUATORS_CONSTRAINT = `Choose 1 to ${MAX_EVALUATORS} evaluators.`;
export const ONE_PER_LINE = 'Enter one per line.';

/** The built-in evaluators of AgentCore Evaluations. */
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

export interface BatchEvaluationFormValues {
  name: string;
  description: string;
  evaluatorIds: string[];
  serviceNames: string;
  logGroupNames: string;
  logGroupNamePrefixes: string;
  sessionIds: string;
}

export type BatchEvaluationFormErrors = Partial<Record<keyof BatchEvaluationFormValues, string>>;

export const EMPTY_BATCH_EVALUATION_FORM: BatchEvaluationFormValues = {
  name: '',
  description: '',
  evaluatorIds: [],
  serviceNames: '',
  logGroupNames: '',
  logGroupNamePrefixes: '',
  sessionIds: '',
};

function logGroupError(text: string): string | undefined {
  return parseLines(text).every((name) => LOG_GROUP_PATTERN.test(name))
    ? undefined
    : 'Use letters, numbers and the characters . - _ / # in each name.';
}

export function validateBatchEvaluationForm(
  values: BatchEvaluationFormValues,
): BatchEvaluationFormErrors {
  const errors: BatchEvaluationFormErrors = {};
  if (!values.name) errors.name = 'Enter a name.';
  else if (!NAME_PATTERN.test(values.name)) errors.name = NAME_CONSTRAINT;
  if (values.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `Use at most ${MAX_DESCRIPTION_LENGTH} characters.`;
  }
  if (values.evaluatorIds.length === 0 || values.evaluatorIds.length > MAX_EVALUATORS) {
    errors.evaluatorIds = EVALUATORS_CONSTRAINT;
  }
  if (parseLines(values.serviceNames).length === 0) {
    errors.serviceNames = 'Enter at least one service name.';
  }
  errors.logGroupNames = logGroupError(values.logGroupNames);
  errors.logGroupNamePrefixes = logGroupError(values.logGroupNamePrefixes);
  return errors;
}

export function hasBatchEvaluationFormErrors(errors: BatchEvaluationFormErrors): boolean {
  return Object.values(errors).some(Boolean);
}

export function toStartBatchEvaluationInput(
  values: BatchEvaluationFormValues,
): StartBatchEvaluationInput {
  const optionalList = (text: string) => {
    const lines = parseLines(text);
    return lines.length > 0 ? lines : undefined;
  };
  const input: StartBatchEvaluationInput = {
    name: values.name,
    evaluatorIds: values.evaluatorIds,
    serviceNames: parseLines(values.serviceNames),
  };
  if (values.description) input.description = values.description;
  const logGroupNames = optionalList(values.logGroupNames);
  const logGroupNamePrefixes = optionalList(values.logGroupNamePrefixes);
  const sessionIds = optionalList(values.sessionIds);
  if (logGroupNames) input.logGroupNames = logGroupNames;
  if (logGroupNamePrefixes) input.logGroupNamePrefixes = logGroupNamePrefixes;
  if (sessionIds) input.sessionIds = sessionIds;
  return input;
}
