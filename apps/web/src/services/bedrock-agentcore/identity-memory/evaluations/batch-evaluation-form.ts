import { logGroupsError, type LogGroupValues, toLogGroupLists } from '../../components/log-groups';
import { parseLines } from '../identity-memory-format';
import type { StartBatchEvaluationInput } from '../identity-memory-types';

// The emulator's rules (docs/screens/agentcore-identity-memory.md "Emulator behaviour")
const NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/;
export const MAX_DESCRIPTION_LENGTH = 200;
export const MAX_EVALUATORS = 10;

export const NAME_CONSTRAINT =
  'Start with a letter. Up to 48 letters, numbers and underscores (_).';
export const EVALUATORS_CONSTRAINT = `Choose 1 to ${MAX_EVALUATORS} evaluators.`;
export const ONE_PER_LINE = 'Enter one per line.';

export interface BatchEvaluationFormValues extends LogGroupValues {
  name: string;
  description: string;
  evaluatorIds: string[];
  serviceNames: string;
  sessionIds: string;
}

export type BatchEvaluationFormErrors = Partial<Record<keyof BatchEvaluationFormValues, string>>;

export const EMPTY_BATCH_EVALUATION_FORM: BatchEvaluationFormValues = {
  name: '',
  description: '',
  evaluatorIds: [],
  serviceNames: '',
  logGroupChoice: 'NAMES',
  logGroups: '',
  sessionIds: '',
};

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
  errors.logGroups = logGroupsError(values.logGroups);
  return errors;
}

export function hasBatchEvaluationFormErrors(errors: BatchEvaluationFormErrors): boolean {
  return Object.values(errors).some(Boolean);
}

export function toStartBatchEvaluationInput(
  values: BatchEvaluationFormValues,
): StartBatchEvaluationInput {
  const input: StartBatchEvaluationInput = {
    name: values.name,
    evaluatorIds: values.evaluatorIds,
    serviceNames: parseLines(values.serviceNames),
    ...toLogGroupLists(values),
  };
  if (values.description) input.description = values.description;
  const sessionIds = parseLines(values.sessionIds);
  if (sessionIds.length > 0) input.sessionIds = sessionIds;
  return input;
}
