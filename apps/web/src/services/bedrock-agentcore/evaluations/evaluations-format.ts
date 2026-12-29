import { EMPTY_VALUE } from '../../../config';
import type { StatusDisplay } from '../identity-memory/identity-memory-format';
import type {
  EvaluationConfigurationSummary,
  EvaluatorLevel,
  EvaluatorSummary,
  FilterOperator,
} from './evaluations-types';

const BUILT_IN_TYPE = 'Builtin';

const EVALUATOR_TYPES: Record<string, string> = {
  [BUILT_IN_TYPE]: 'Builtin',
  Custom: 'Custom',
  CustomCode: 'Custom code',
  CustomDerived: 'Custom derived',
  ThirdParty: 'Third party',
};

export const LEVEL_LABELS: Record<EvaluatorLevel, string> = {
  SESSION: 'Session',
  TRACE: 'Trace',
  TOOL_CALL: 'Tool call',
};

const STATUSES: Record<string, StatusDisplay> = {
  ACTIVE: { type: 'success', label: 'Active' },
  CREATING: { type: 'in-progress', label: 'Creating' },
  UPDATING: { type: 'in-progress', label: 'Updating' },
  DELETING: { type: 'in-progress', label: 'Deleting' },
  CREATE_FAILED: { type: 'error', label: 'Create failed' },
  UPDATE_FAILED: { type: 'error', label: 'Update failed' },
  ERROR: { type: 'error', label: 'Error' },
};

export const FILTER_OPERATOR_LABELS: Record<FilterOperator, string> = {
  Equals: 'Equals',
  NotEquals: 'Does not equal',
  Contains: 'Contains',
  NotContains: 'Does not contain',
  GreaterThan: 'Greater than',
  GreaterThanOrEqual: 'Greater than or equal',
  LessThan: 'Less than',
  LessThanOrEqual: 'Less than or equal',
};

/** Names of the service for settings that no form has. */
const SETTING_LABELS: Record<string, string> = {
  additionalModelRequestFields: 'additional model request fields',
  stopSequences: 'stop sequences',
  insights: 'insights',
  clusteringConfig: 'clustering of the insights',
};

export function isBuiltIn({ type }: Pick<EvaluatorSummary, 'type'>): boolean {
  return type === BUILT_IN_TYPE;
}

/** The console's groups of the built-in evaluators, in its order. */
export const EVALUATOR_CATEGORIES = [
  'Response quality evaluators',
  'Task completion evaluators',
  'Component level evaluators',
  'Safety evaluators',
] as const;

const SAFETY_EVALUATORS = ['Builtin.Harmfulness', 'Builtin.Stereotyping'];

/** The service tells only the level of an evaluator, which each group but the last one has. */
export function evaluatorCategory({
  id,
  level,
}: Pick<EvaluatorSummary, 'id' | 'level'>): (typeof EVALUATOR_CATEGORIES)[number] {
  if (SAFETY_EVALUATORS.includes(id)) return 'Safety evaluators';
  if (level === 'SESSION') return 'Task completion evaluators';
  if (level === 'TOOL_CALL') return 'Component level evaluators';
  return 'Response quality evaluators';
}

/** "Builtin.GoalSuccessRate" as "Goal success rate". The name of another evaluator stays. */
export function formatEvaluatorName(name: string): string {
  const [prefix, ...parts] = name.split('.');
  if (prefix !== BUILT_IN_TYPE || parts.length === 0) return name;
  const words = parts.join(' ').replace(/([a-z])([A-Z])/g, '$1 $2');
  return words.charAt(0) + words.slice(1).toLowerCase();
}

/** The service starts these descriptions with a kind of metric, which the group says already. */
export function builtInDescription({
  description,
}: Pick<EvaluatorSummary, 'description'>): string | undefined {
  return description?.replace(/^[A-Za-z ]+ Metric\. /, '');
}

/** The IDs of the evaluators that the service provides, such as "Builtin.Correctness". */
const PROVIDED_EVALUATOR_PATTERN = /^(Builtin|ThirdParty)\./;

export function isProvidedEvaluator(id: string): boolean {
  return PROVIDED_EVALUATOR_PATTERN.test(id);
}

/**
 * Whether a configuration names an evaluator that is gone: the service deletes one that is in use.
 * `evaluators` is undefined while nobody knows.
 */
export function isDeletedEvaluator(
  id: string,
  evaluators: readonly EvaluatorSummary[] | undefined,
): boolean {
  if (!evaluators || isProvidedEvaluator(id)) return false;
  return !evaluators.some((evaluator) => evaluator.id === id);
}

export function formatEvaluatorType(type: string | null): string {
  return type ? (EVALUATOR_TYPES[type] ?? type) : EMPTY_VALUE;
}

export function formatLevel(level: string | null): string {
  return level ? (LEVEL_LABELS[level as EvaluatorLevel] ?? level) : EMPTY_VALUE;
}

export function evaluationStatus(status: string | null): StatusDisplay | null {
  return status ? (STATUSES[status] ?? { type: 'info', label: status }) : null;
}

export function executionStatus(isEnabled: boolean): StatusDisplay {
  return isEnabled ? { type: 'success', label: 'Enabled' } : { type: 'stopped', label: 'Disabled' };
}

/** While true, the service refuses every change with a conflict. */
export function isChanging({
  status,
}: Pick<EvaluationConfigurationSummary | EvaluatorSummary, 'status'>): boolean {
  return ['CREATING', 'UPDATING', 'DELETING'].includes(status ?? '');
}

export function formatOtherSettings(names: readonly string[]): string {
  return names.map((name) => SETTING_LABELS[name] ?? name).join(', ');
}
