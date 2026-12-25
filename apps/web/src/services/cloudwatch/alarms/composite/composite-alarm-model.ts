import { type FieldTexts, reapplyFields } from '../../../../utils/edited-form';
import { toTagMap, validateTags, type TagDraft } from '../../../../utils/tags';
import {
  describeActions,
  splitAlarmActions,
  toActionArns,
  validateActionDrafts,
  type AlarmActionDraft,
  type KeptAction,
} from '../actions/alarm-actions-model';
import type {
  AlarmEdit,
  AlarmState,
  AlarmSummary,
  CompositeAlarmSettings,
  CreateCompositeAlarmInput,
} from '../alarms-types';

const MAX_NAME_LENGTH = 255;
const MAX_DESCRIPTION_LENGTH = 1024;
export const MAX_RULE_LENGTH = 10_240;
/** The console's defaults for the actions suppressor, in seconds. */
export const DEFAULT_WAIT_PERIOD_SECONDS = 120;
export const DEFAULT_EXTENSION_PERIOD_SECONDS = 60;
export const MAX_SUPPRESSOR_PERIOD_SECONDS = 86_400;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
/** One condition of a rule the builder can show: optional NOT, a state function, an alarm. */
const CONDITION_PATTERN =
  /^\s*(NOT\s+)?(ALARM|OK|INSUFFICIENT_DATA)\(\s*("([^"]+)"|([^\s"()]+))\s*\)/;
const OPERATOR_PATTERN = /^\s+(AND|OR)\s+/;

export type RuleOperator = 'AND' | 'OR';
export type RuleMode = 'builder' | 'editor';

export interface RuleCondition {
  alarmName: string;
  state: AlarmState;
  /** NOT: the condition holds while the alarm is not in that state. */
  negated: boolean;
}

export interface CompositeAlarmValues {
  ruleMode: RuleMode;
  conditions: RuleCondition[];
  operator: RuleOperator;
  ruleText: string;
  actions: AlarmActionDraft[];
  keptActions: KeptAction[];
  /** Empty for no suppressor. */
  actionsSuppressor: string;
  waitPeriodText: string;
  extensionPeriodText: string;
  name: string;
  description: string;
  tags: TagDraft[];
}

export interface CompositeAlarmErrors {
  conditions?: Array<string | null>;
  rule?: string;
  actions?: Array<string | null>;
  waitPeriod?: string;
  extensionPeriod?: string;
  name?: string;
  description?: string;
  tags?: Array<string | null>;
}

export function createCondition(alarmName = ''): RuleCondition {
  return { alarmName, state: 'ALARM', negated: false };
}

export function createCompositeValues(alarmNames: readonly string[] = []): CompositeAlarmValues {
  return {
    ruleMode: 'builder',
    conditions: alarmNames.length > 0 ? alarmNames.map(createCondition) : [createCondition()],
    operator: 'OR',
    ruleText: '',
    actions: [],
    keptActions: [],
    actionsSuppressor: '',
    waitPeriodText: String(DEFAULT_WAIT_PERIOD_SECONDS),
    extensionPeriodText: String(DEFAULT_EXTENSION_PERIOD_SECONDS),
    name: '',
    description: '',
    tags: [],
  };
}

/** ALARM("checkout-errors") OR NOT OK("orders-latency"). */
export function buildRule(conditions: readonly RuleCondition[], operator: RuleOperator): string {
  return conditions
    .map(({ alarmName, state, negated }) => `${negated ? 'NOT ' : ''}${state}("${alarmName}")`)
    .join(` ${operator} `);
}

/**
 * The conditions of a rule the builder can show: conditions joined by one operator, without
 * parentheses, TRUE or FALSE. Null for any other rule, which stays in the rule editor.
 */
export function parseRule(
  rule: string,
): { conditions: RuleCondition[]; operator: RuleOperator } | null {
  const conditions: RuleCondition[] = [];
  let operator: RuleOperator | null = null;
  let rest = rule;
  for (;;) {
    const match = CONDITION_PATTERN.exec(rest);
    if (!match) return null;
    conditions.push({
      negated: Boolean(match[1]),
      state: match[2] as AlarmState,
      alarmName: match[4] ?? match[5] ?? '',
    });
    rest = rest.slice(match[0].length);
    if (rest.trim() === '') break;
    const operatorMatch = OPERATOR_PATTERN.exec(rest);
    if (!operatorMatch) return null;
    const next = operatorMatch[1] as RuleOperator;
    if (operator && operator !== next) return null;
    operator = next;
    rest = rest.slice(operatorMatch[0].length);
  }
  return { conditions, operator: operator ?? 'OR' };
}

export function currentRule(values: CompositeAlarmValues): string {
  return values.ruleMode === 'builder'
    ? buildRule(values.conditions, values.operator)
    : values.ruleText.trim();
}

function parseSeconds(text: string): number | null {
  const trimmed = text.trim();
  if (!WHOLE_NUMBER_PATTERN.test(trimmed)) return null;
  const seconds = Number(trimmed);
  return seconds <= MAX_SUPPRESSOR_PERIOD_SECONDS ? seconds : null;
}

const PERIOD_ERROR = `Enter a whole number of seconds from 0 to ${MAX_SUPPRESSOR_PERIOD_SECONDS}.`;

export function validateCompositeAlarm(
  values: CompositeAlarmValues,
  { takenNames }: { takenNames: ReadonlySet<string> },
): CompositeAlarmErrors {
  const errors: CompositeAlarmErrors = {};
  if (values.ruleMode === 'builder') {
    const conditionErrors = values.conditions.map((condition) => {
      if (!condition.alarmName) return 'Choose an alarm.';
      // The builder quotes each name, so a name with a quote has to be written by hand
      return condition.alarmName.includes('"')
        ? 'Use the rule editor for alarm names with double quotes.'
        : null;
    });
    if (values.conditions.length === 0) errors.rule = 'Add at least one condition.';
    if (conditionErrors.some(Boolean)) errors.conditions = conditionErrors;
  } else if (!values.ruleText.trim()) {
    errors.rule = 'Enter a rule.';
  } else if (values.ruleText.length > MAX_RULE_LENGTH) {
    errors.rule = `Rules can be up to ${MAX_RULE_LENGTH} characters long.`;
  }
  const actionErrors = validateActionDrafts(values.actions, {
    watchesInstance: false,
    keptActions: values.keptActions,
  });
  if (actionErrors.some(Boolean)) errors.actions = actionErrors;
  if (values.actionsSuppressor) {
    if (parseSeconds(values.waitPeriodText) === null) errors.waitPeriod = PERIOD_ERROR;
    if (parseSeconds(values.extensionPeriodText) === null) errors.extensionPeriod = PERIOD_ERROR;
  }
  const name = values.name.trim();
  if (!name) {
    errors.name = 'Enter an alarm name.';
  } else if (name.length > MAX_NAME_LENGTH) {
    errors.name = `Alarm names can be up to ${MAX_NAME_LENGTH} characters long.`;
  } else if (takenNames.has(name)) {
    errors.name = `An alarm named ${name} already exists. Enter another name.`;
  }
  if (values.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `Descriptions can be up to ${MAX_DESCRIPTION_LENGTH} characters long.`;
  }
  const tagErrors = validateTags(values.tags);
  if (tagErrors.some(Boolean)) errors.tags = tagErrors;
  return errors;
}

export function hasCompositeErrors(errors: CompositeAlarmErrors): boolean {
  return Object.values(errors).some(Boolean);
}

/** Call once validated. */
export function toCompositeSettings(values: CompositeAlarmValues): CompositeAlarmSettings {
  const description = values.description.trim();
  const suppressor = values.actionsSuppressor;
  return {
    description: description || undefined,
    alarmRule: currentRule(values),
    ...toActionArns(values.actions, values.keptActions),
    ...(suppressor
      ? {
          actionsSuppressor: suppressor,
          actionsSuppressorWaitPeriod: parseSeconds(values.waitPeriodText) ?? 0,
          actionsSuppressorExtensionPeriod: parseSeconds(values.extensionPeriodText) ?? 0,
        }
      : {}),
  };
}

/**
 * The edit of a stored alarm. The builder writes a rule in its own way, so a rule that the user
 * left alone goes back as it is stored.
 */
export function toCompositeEdit(
  values: CompositeAlarmValues,
  opened: CompositeAlarmValues,
  { alarmRule }: AlarmSummary,
): AlarmEdit<CompositeAlarmSettings> {
  const loaded = { ...toCompositeSettings(opened), alarmRule: alarmRule ?? '' };
  const settings = toCompositeSettings(values);
  const isRuleUntouched = currentRule(values) === currentRule(opened);
  return {
    settings: isRuleUntouched ? { ...settings, alarmRule: loaded.alarmRule } : settings,
    loaded,
  };
}

/** The user's changes, put into the alarm as somebody else saved it meanwhile. */
export function reapplyCompositeEdits(
  opened: CompositeAlarmValues,
  current: CompositeAlarmValues,
  reopened: CompositeAlarmValues,
): CompositeAlarmValues {
  return reapplyFields(opened, current, reopened, [
    ['ruleMode', 'conditions', 'operator', 'ruleText'],
    ['actionsSuppressor', 'waitPeriodText', 'extensionPeriodText'],
  ]);
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeCompositeAlarm(values: CompositeAlarmValues): FieldTexts {
  const hasSuppressor = values.actionsSuppressor !== '';
  return {
    'Alarm rule': currentRule(values),
    Actions: describeActions(values.actions, values.keptActions),
    'Suppressor alarm': values.actionsSuppressor,
    'Wait period (seconds)': hasSuppressor ? values.waitPeriodText : '',
    'Extension period (seconds)': hasSuppressor ? values.extensionPeriodText : '',
    'Alarm description': values.description,
  };
}

export function toCreateCompositeInput(values: CompositeAlarmValues): CreateCompositeAlarmInput {
  const tags = toTagMap(values.tags);
  return {
    name: values.name.trim(),
    ...toCompositeSettings(values),
    ...(Object.keys(tags).length > 0 ? { tags } : {}),
  };
}

/** The form's values for an existing composite alarm, to edit it. */
export function compositeValuesFromAlarm(alarm: AlarmSummary): CompositeAlarmValues {
  const initial = createCompositeValues();
  const rule = alarm.alarmRule ?? '';
  const parsed = parseRule(rule);
  const { drafts, keptActions } = splitAlarmActions(alarm);
  return {
    ...initial,
    ruleMode: parsed ? 'builder' : 'editor',
    conditions: parsed?.conditions ?? initial.conditions,
    operator: parsed?.operator ?? initial.operator,
    ruleText: rule,
    actions: drafts,
    keptActions,
    actionsSuppressor: alarm.actionsSuppressor ?? '',
    waitPeriodText: String(alarm.actionsSuppressorWaitPeriod ?? DEFAULT_WAIT_PERIOD_SECONDS),
    extensionPeriodText: String(
      alarm.actionsSuppressorExtensionPeriod ?? DEFAULT_EXTENSION_PERIOD_SECONDS,
    ),
    name: alarm.name,
    description: alarm.description ?? '',
  };
}
