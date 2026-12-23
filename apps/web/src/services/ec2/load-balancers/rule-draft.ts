import { isValidSource } from '../security-groups/security-group-rules';
import { isPlainTagText, PLAIN_TAG_TEXT_ERROR } from '../shared/plain-tags';
import {
  emptyActionDraft,
  toActionDraft,
  toActionInput,
  validateAction,
  type ActionDraft,
  type ActionErrors,
  type ListenerDraft,
} from './listener-draft';
import type {
  RuleChanges,
  RuleConditionInput,
  RuleInput,
  RuleSummary,
} from './load-balancer-types';

// The limits of CreateRule
export const MAX_CONDITION_VALUES = 5;
const MIN_PRIORITY = 1;
export const MAX_PRIORITY = 50_000;
const MAX_NAME_LENGTH = 256;
const MAX_VALUE_LENGTH = 128;
const MAX_HEADER_NAME_LENGTH = 40;
const MAX_METHOD_LENGTH = 40;

export type ConditionField = RuleConditionInput['field'];

interface ConditionType {
  field: ConditionField;
  label: string;
  /** Whether a rule can have the condition more than once. */
  repeats: boolean;
  /** Whether the values can be regular expressions. */
  hasRegex: boolean;
  placeholder: string;
  constraint: string;
}

export const CONDITION_TYPES: readonly ConditionType[] = [
  {
    field: 'host-header',
    label: 'Host header',
    repeats: false,
    hasRegex: true,
    placeholder: '*.example.com',
    constraint: 'Up to 128 characters. Use * and ? as wildcards.',
  },
  {
    field: 'path-pattern',
    label: 'Path',
    repeats: false,
    hasRegex: true,
    placeholder: '/api/*',
    constraint: 'Up to 128 characters, and case-sensitive. Use * and ? as wildcards.',
  },
  {
    field: 'http-header',
    label: 'HTTP header',
    repeats: true,
    hasRegex: true,
    placeholder: '*Chrome*',
    constraint: 'Up to 128 characters. Use * and ? as wildcards.',
  },
  {
    field: 'http-request-method',
    label: 'HTTP request method',
    repeats: false,
    hasRegex: false,
    placeholder: 'GET',
    constraint: 'Capital letters, - and _.',
  },
  {
    field: 'query-string',
    label: 'Query string',
    repeats: true,
    hasRegex: false,
    placeholder: 'value',
    constraint: 'Up to 128 characters. Use * and ? as wildcards. The key is optional.',
  },
  {
    field: 'source-ip',
    label: 'Source IP',
    repeats: false,
    hasRegex: false,
    placeholder: '192.0.2.0/24',
    constraint: 'A CIDR block such as 192.0.2.0/24.',
  },
];

export function conditionTypeOf(field: ConditionField): ConditionType {
  const type = CONDITION_TYPES.find((candidate) => candidate.field === field);
  if (!type) throw new Error(`Unknown rule condition: ${field}`);
  return type;
}

/** The key is only for query strings. */
export interface ConditionValueDraft {
  key: string;
  value: string;
}

export interface ConditionDraft {
  field: ConditionField;
  headerName: string;
  isRegex: boolean;
  values: ConditionValueDraft[];
}

export interface RuleDraft {
  name: string;
  priority: string;
  conditions: ConditionDraft[];
  action: ActionDraft;
}

export interface ConditionErrors {
  headerName?: string;
  values: Array<string | undefined>;
}

export interface RuleErrors {
  name?: string;
  priority?: string;
  /** About the conditions together. */
  conditionsSummary?: string;
  conditions: ConditionErrors[];
  action: ActionErrors;
}

export function emptyCondition(field: ConditionField): ConditionDraft {
  return { field, headerName: '', isRegex: false, values: [{ key: '', value: '' }] };
}

export function emptyRuleDraft(): RuleDraft {
  return {
    name: '',
    priority: '',
    conditions: [emptyCondition('path-pattern')],
    action: emptyActionDraft(),
  };
}

function isConditionField(field: string): field is ConditionField {
  return CONDITION_TYPES.some((type) => type.field === field);
}

export function toRuleDraft(rule: RuleSummary): RuleDraft {
  return {
    name: rule.name ?? '',
    priority: rule.priority,
    conditions: rule.conditions.flatMap((condition) =>
      isConditionField(condition.field)
        ? [
            {
              field: condition.field,
              headerName: condition.headerName ?? '',
              isRegex: condition.isRegex,
              values:
                condition.field === 'query-string'
                  ? condition.queryStrings.map(({ key, value }) => ({ key: key ?? '', value }))
                  : condition.values.map((value) => ({ key: '', value })),
            },
          ]
        : [],
    ),
    action: toActionDraft(rule.actions[0]),
  };
}

export function countConditionValues(conditions: readonly ConditionDraft[]): number {
  return conditions.reduce((total, condition) => total + condition.values.length, 0);
}

function valueError(field: ConditionField, { key, value }: ConditionValueDraft) {
  if (!value.trim()) return 'Enter a value.';
  if (field === 'source-ip') {
    return value.includes('/') && isValidSource(value.trim())
      ? undefined
      : 'Enter a CIDR block such as 192.0.2.0/24.';
  }
  if (field === 'http-request-method') {
    return /^[A-Z_-]+$/.test(value) && value.length <= MAX_METHOD_LENGTH
      ? undefined
      : `Use up to ${MAX_METHOD_LENGTH} capital letters, - and _.`;
  }
  return value.length > MAX_VALUE_LENGTH || key.length > MAX_VALUE_LENGTH
    ? `Enter up to ${MAX_VALUE_LENGTH} characters.`
    : undefined;
}

function validateCondition(condition: ConditionDraft): ConditionErrors {
  const isHeader = condition.field === 'http-header';
  return {
    headerName:
      isHeader &&
      !(
        /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(condition.headerName) &&
        condition.headerName.length <= MAX_HEADER_NAME_LENGTH
      )
        ? `Enter a header name of up to ${MAX_HEADER_NAME_LENGTH} letters, numbers and hyphens.`
        : undefined,
    values: condition.values.map((value) => valueError(condition.field, value)),
  };
}

export function priorityError(
  priority: string,
  usedPriorities: ReadonlySet<number>,
): string | undefined {
  const value = Number(priority);
  if (
    !priority.trim() ||
    !Number.isInteger(value) ||
    value < MIN_PRIORITY ||
    value > MAX_PRIORITY
  ) {
    return `Enter a priority from ${MIN_PRIORITY} to ${MAX_PRIORITY}.`;
  }
  return usedPriorities.has(value) ? 'This priority is in use.' : undefined;
}

export function validateRule(
  draft: RuleDraft,
  listener: Pick<ListenerDraft, 'protocol' | 'port'>,
  usedPriorities: ReadonlySet<number>,
): RuleErrors {
  const valueCount = countConditionValues(draft.conditions);
  return {
    name:
      draft.name.length > MAX_NAME_LENGTH
        ? `Enter up to ${MAX_NAME_LENGTH} characters.`
        : isPlainTagText(draft.name)
          ? undefined
          : PLAIN_TAG_TEXT_ERROR,
    priority: priorityError(draft.priority, usedPriorities),
    conditionsSummary:
      valueCount === 0
        ? 'Add at least one condition.'
        : valueCount > MAX_CONDITION_VALUES
          ? `A rule can have up to ${MAX_CONDITION_VALUES} condition values.`
          : undefined,
    conditions: draft.conditions.map(validateCondition),
    action: validateAction(draft.action, listener),
  };
}

function toConditionInput({
  field,
  headerName,
  isRegex,
  values,
}: ConditionDraft): RuleConditionInput {
  const texts = values.map(({ value }) => value.trim());
  const regexOption = isRegex ? { isRegex } : {};
  if (field === 'http-header') return { field, headerName, values: texts, ...regexOption };
  if (field === 'query-string') {
    return {
      field,
      queryStrings: values.map(({ key, value }) => ({
        key: key.trim() || undefined,
        value: value.trim(),
      })),
    };
  }
  if (field === 'path-pattern' || field === 'host-header') {
    return { field, values: texts, ...regexOption };
  }
  return { field, values: texts };
}

export function toRuleInput(draft: RuleDraft): RuleInput {
  return {
    name: draft.name.trim() || undefined,
    priority: Number(draft.priority),
    conditions: draft.conditions.map(toConditionInput),
    action: toActionInput(draft.action),
  };
}

/** Only the parts that differ from the loaded ones: each of them is saved as a whole. */
export function toRuleChanges(draft: RuleDraft, loadedDraft: RuleDraft): RuleChanges {
  const next = toRuleInput(draft);
  const loaded = toRuleInput(loadedDraft);
  const isSame = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);
  return {
    name: next.name === loaded.name ? undefined : (next.name ?? ''),
    priority: next.priority === loaded.priority ? undefined : next.priority,
    conditions: isSame(next.conditions, loaded.conditions) ? undefined : next.conditions,
    action: isSame(next.action, loaded.action) ? undefined : next.action,
  };
}
