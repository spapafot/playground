import { isSameValue } from '../../../../../utils/changed-fields';
import { errorsOfChanges, type FieldTexts, reapplyFields } from '../../../../../utils/edited-form';
import type {
  ContributorInsightsRule,
  ContributorInsightsRuleInput,
  ContributorInsightsRuleSettings,
  RuleFilter,
  RuleFilterOperator,
} from './log-settings-types';

export const MAX_RULE_KEYS = 4;
export const MAX_RULE_FILTERS = 4;
export const MAX_RULE_LOG_GROUPS = 20;
const MAX_RULE_NAME_LENGTH = 128;
const PRINTABLE_ASCII = /^[\x20-\x7E]+$/;
const COMPARISONS: readonly RuleFilterOperator[] = [
  'GreaterThan',
  'LessThan',
  'EqualTo',
  'NotEqualTo',
];

export interface FilterDraft {
  match: string;
  operator: RuleFilterOperator;
  /** Comma-separated values, one number, or "true" / "false" for IsPresent. */
  values: string;
}

export interface RuleDraft {
  name: string;
  logGroupNames: string[];
  logFormat: 'JSON' | 'CLF';
  keys: string[];
  aggregateOn: 'Count' | 'Sum';
  valueField: string;
  filters: FilterDraft[];
  enabled: boolean;
}

export type RuleErrors = Partial<
  Record<'name' | 'logGroupNames' | 'keys' | 'valueField' | 'filters', string>
>;

export function emptyRuleDraft(logGroupName: string): RuleDraft {
  return {
    name: '',
    logGroupNames: [logGroupName],
    logFormat: 'JSON',
    keys: [''],
    aggregateOn: 'Count',
    valueField: '',
    filters: [],
    enabled: true,
  };
}

function isComparison(operator: RuleFilterOperator): boolean {
  return COMPARISONS.includes(operator);
}

function filterValues(filter: FilterDraft): RuleFilter['values'] | undefined {
  if (filter.operator === 'IsPresent') return filter.values !== 'false';
  if (isComparison(filter.operator)) {
    const number = Number(filter.values.trim());
    return filter.values.trim() && Number.isFinite(number) ? [number] : undefined;
  }
  const values = filter.values
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
  return values.length > 0 ? values : undefined;
}

function nameError(name: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return 'Enter a rule name.';
  if (trimmed.length > MAX_RULE_NAME_LENGTH) {
    return `Rule names can be up to ${MAX_RULE_NAME_LENGTH} characters.`;
  }
  if (!PRINTABLE_ASCII.test(trimmed)) return 'Rule names use printable ASCII characters.';
  return undefined;
}

export function ruleErrors(draft: RuleDraft): RuleErrors {
  const errors: RuleErrors = {};
  const name = nameError(draft.name);
  if (name) errors.name = name;
  if (draft.logGroupNames.length === 0) errors.logGroupNames = 'Choose at least one log group.';
  else if (draft.logGroupNames.length > MAX_RULE_LOG_GROUPS) {
    errors.logGroupNames = `A rule can cover up to ${MAX_RULE_LOG_GROUPS} log groups.`;
  }
  const keys = draft.keys.map((key) => key.trim());
  if (keys.length === 0 || keys.some((key) => !key)) errors.keys = 'Enter each key field.';
  if (draft.aggregateOn === 'Sum' && !draft.valueField.trim()) {
    errors.valueField = 'Enter the field to sum.';
  }
  if (draft.filters.some((filter) => !filter.match.trim() || !filterValues(filter))) {
    errors.filters = 'Enter a field and a value for each filter. Comparisons take one number.';
  }
  return errors;
}

/** What is wrong with an edit. A stored value that the user left alone blocks no other change. */
export function ruleEditErrors(draft: RuleDraft, opened: RuleDraft): RuleErrors {
  return errorsOfChanges(ruleErrors(draft), draft, opened, {
    valueField: ['aggregateOn', 'valueField'],
  });
}

/** The user's changes, put into the rule as somebody else saved it meanwhile. */
export function reapplyRuleEdits(
  opened: RuleDraft,
  current: RuleDraft,
  reopened: RuleDraft,
): RuleDraft {
  // The keys, the value and the filters name fields of the log format, and say together what counts
  return reapplyFields(opened, current, reopened, [
    ['logFormat', 'keys', 'aggregateOn', 'valueField', 'filters'],
  ]);
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeRule(draft: RuleDraft): FieldTexts {
  return {
    'Log groups': draft.logGroupNames.join(', '),
    'Log format': draft.logFormat,
    Keys: draft.keys.join(', '),
    'Aggregate on': draft.aggregateOn === 'Sum' ? `Sum of ${draft.valueField}` : draft.aggregateOn,
    Filters: draft.filters
      .map(({ match, operator, values }) => `${match} ${operator} ${values}`)
      .join('; '),
    State: draft.enabled ? 'Enabled' : 'Disabled',
  };
}

function filterDraftOf(filter: RuleFilter): FilterDraft {
  const values = Array.isArray(filter.values) ? filter.values.join(', ') : String(filter.values);
  return { match: filter.match, operator: filter.operator, values };
}

/** The form's values for a saved rule, so editing starts from what is stored. */
export function draftFromRule(rule: ContributorInsightsRule): RuleDraft {
  return {
    name: rule.name,
    logGroupNames: rule.logGroupNames,
    logFormat: rule.logFormat,
    keys: rule.keys.length > 0 ? rule.keys : [''],
    aggregateOn: rule.aggregateOn,
    valueField: rule.valueField ?? '',
    filters: rule.filters.map(filterDraftOf),
    enabled: rule.enabled,
  };
}

/** The settings of a stored rule, in the shape that a save takes. */
export function ruleSettings(rule: ContributorInsightsRule): ContributorInsightsRuleSettings {
  const { logGroupNames, logFormat, keys, aggregateOn, valueField, filters, enabled } = rule;
  return {
    logGroupNames,
    logFormat,
    keys,
    aggregateOn,
    ...(valueField === null ? {} : { valueField }),
    filters,
    enabled,
  };
}

function toRuleFilter(filter: FilterDraft, storedFilters: RuleFilter[]): RuleFilter {
  // The text of the form can't tell 500 from "500", so an unchanged filter goes back as stored
  const stored = storedFilters.find((item) => isSameValue(filterDraftOf(item), filter));
  return (
    stored ?? {
      match: filter.match.trim(),
      operator: filter.operator,
      values: filterValues(filter) ?? [],
    }
  );
}

/** `rule` is the stored rule when the draft edits one. */
export function toRuleInput(
  draft: RuleDraft,
  rule?: ContributorInsightsRule,
): ContributorInsightsRuleInput {
  return {
    name: draft.name.trim(),
    logGroupNames: draft.logGroupNames,
    logFormat: draft.logFormat,
    keys: draft.keys.map((key) => key.trim()),
    aggregateOn: draft.aggregateOn,
    ...(draft.aggregateOn === 'Sum' ? { valueField: draft.valueField.trim() } : {}),
    filters: draft.filters.map((filter) => toRuleFilter(filter, rule?.filters ?? [])),
    enabled: draft.enabled,
  };
}

export function formatRuleFilter(filter: RuleFilter): string {
  const values = Array.isArray(filter.values) ? filter.values.join(', ') : String(filter.values);
  return `${filter.match} ${filter.operator} ${values}`;
}
