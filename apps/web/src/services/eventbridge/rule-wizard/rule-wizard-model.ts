import { fromTagMap, type TagDraft, toTagMap } from '../../../utils/tags';
import { isFifoQueueName, prettyPrintJson, resourceNameFromArn } from '../eventbridge-format';
import { DEFAULT_EVENT_BUS_NAME } from '../eventbridge-paths';
import { hasTagErrors, validateEventBridgeTags } from '../eventbridge-tags';
import type {
  CreateRuleInput,
  RuleDetail,
  RuleInput,
  RuleTargetInput,
  TargetKind,
} from '../eventbridge-types';

export const MAX_TARGETS = 5;
const MAX_RULE_NAME_LENGTH = 64;
const MAX_DESCRIPTION_LENGTH = 512;
const MAX_EVENT_PATTERN_LENGTH = 4096;
const MAX_MESSAGE_GROUP_ID_LENGTH = 128;
const RULE_NAME_PATTERN = /^[A-Za-z0-9._-]+$/;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
const RATE_EXPRESSION_PATTERN = /^rate\((\d+) (minute|minutes|hour|hours|day|days)\)$/;
const CRON_EXPRESSION_PATTERN = /^cron\((.+)\)$/;
const CRON_FIELD_COUNT = 6;
const ANY_VALUE = '?';
const JSON_INDENT = 2;
const DEFAULT_RATE_VALUE = '5';
const DEFAULT_ROLE_NAME = 'Amazon_EventBridge_Invoke_Event_Bus';
const MESSAGE_GROUP_ID_PATTERN = /^[A-Za-z0-9!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]{1,128}$/;
const ID_PUNCTUATION = '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~';

export const MESSAGE_GROUP_ID_CONSTRAINT =
  'Message group ID must be 1 to 128 characters. Valid characters are a-z, A-Z, 0-9, and ' +
  `punctuation (${ID_PUNCTUATION}).`;

export const DEFAULT_EVENT_PATTERN = JSON.stringify(
  { source: ['my.application'] },
  null,
  JSON_INDENT,
);

export type RuleKind = 'pattern' | 'schedule';
export type ScheduleMode = 'rate' | 'cron';
export type RateUnit = 'minutes' | 'hours' | 'days';
export type TargetType = Exclude<TargetKind, 'other'>;

export interface CronFields {
  minutes: string;
  hours: string;
  dayOfMonth: string;
  month: string;
  dayOfWeek: string;
  year: string;
}

export interface TargetDraft {
  /** Stable React key; not sent to the API. */
  key: string;
  /** The target's ID on the rule; kept when editing, left for the API to fill when new. */
  id?: string;
  type: TargetType | null;
  arn: string;
  messageGroupId: string;
  roleArn: string;
}

export interface RuleWizardValues {
  name: string;
  description: string;
  eventBusName: string;
  enabled: boolean;
  ruleKind: RuleKind;
  eventPattern: string;
  sampleEvent: string;
  scheduleMode: ScheduleMode;
  rateValue: string;
  rateUnit: RateUnit;
  cron: CronFields;
  targets: TargetDraft[];
  tags: TagDraft[];
}

export interface SampleEventContext {
  id: string;
  accountId: string;
  region: string;
  time: string;
}

export interface RuleDetailErrors {
  name?: string;
  description?: string;
  eventBusName?: string;
}

export interface PatternErrors {
  eventPattern?: string;
  sampleEvent?: string;
}

export interface ScheduleErrors {
  rateValue?: string;
  cron?: string;
}

export interface TargetErrors {
  type?: string;
  arn?: string;
  messageGroupId?: string;
  roleArn?: string;
}

export const DEFAULT_CRON: CronFields = {
  minutes: '0',
  hours: '12',
  dayOfMonth: '*',
  month: '*',
  dayOfWeek: '?',
  year: '*',
};

let targetKeyCounter = 0;

function nextTargetKey(): string {
  targetKeyCounter += 1;
  return `target-${targetKeyCounter}`;
}

export function createEmptyTarget(): TargetDraft {
  return { key: nextTargetKey(), type: null, arn: '', messageGroupId: '', roleArn: '' };
}

/** The console proposes a role for bus targets; the emulator does not check that it exists. */
export function defaultRoleArn(accountId: string): string {
  return `arn:aws:iam::${accountId}:role/${DEFAULT_ROLE_NAME}`;
}

export function buildSampleEvent(context: SampleEventContext): string {
  return JSON.stringify(
    {
      version: '0',
      id: context.id,
      'detail-type': 'MyDetailType',
      source: 'my.application',
      account: context.accountId,
      time: context.time,
      region: context.region,
      resources: [],
      detail: {},
    },
    null,
    JSON_INDENT,
  );
}

export function createDefaultValues(
  eventBusName: string,
  sampleEvent: SampleEventContext,
): RuleWizardValues {
  return {
    name: '',
    description: '',
    eventBusName,
    enabled: true,
    ruleKind: 'pattern',
    eventPattern: DEFAULT_EVENT_PATTERN,
    sampleEvent: buildSampleEvent(sampleEvent),
    scheduleMode: 'rate',
    rateValue: DEFAULT_RATE_VALUE,
    rateUnit: 'minutes',
    cron: { ...DEFAULT_CRON },
    targets: [createEmptyTarget()],
    tags: [],
  };
}

function toRateUnit(unit: string): RateUnit {
  if (unit.startsWith('hour')) return 'hours';
  if (unit.startsWith('day')) return 'days';
  return 'minutes';
}

/** Reads a schedule expression back into the form; unknown shapes keep the defaults. */
export function parseScheduleExpression(
  expression: string,
): Pick<RuleWizardValues, 'scheduleMode' | 'rateValue' | 'rateUnit' | 'cron'> {
  const defaults = {
    scheduleMode: 'rate' as const,
    rateValue: DEFAULT_RATE_VALUE,
    rateUnit: 'minutes' as const,
    cron: { ...DEFAULT_CRON },
  };
  const rateMatch = RATE_EXPRESSION_PATTERN.exec(expression);
  if (rateMatch) {
    return {
      ...defaults,
      rateValue: rateMatch[1] ?? DEFAULT_RATE_VALUE,
      rateUnit: toRateUnit(rateMatch[2] ?? ''),
    };
  }
  const cronMatch = CRON_EXPRESSION_PATTERN.exec(expression);
  const fields = cronMatch?.[1]?.trim().split(/\s+/) ?? [];
  if (fields.length !== CRON_FIELD_COUNT) return defaults;
  const [minutes = '', hours = '', dayOfMonth = '', month = '', dayOfWeek = '', year = ''] = fields;
  return {
    ...defaults,
    scheduleMode: 'cron',
    cron: { minutes, hours, dayOfMonth, month, dayOfWeek, year },
  };
}

export function toTargetType(kind: TargetKind): TargetType | null {
  return kind === 'other' ? null : kind;
}

/** Prefills the wizard from an existing rule for Edit rule. */
export function valuesFromRule(
  rule: RuleDetail,
  sampleEvent: SampleEventContext,
): RuleWizardValues {
  const isSchedule = rule.type === 'Scheduled';
  return {
    ...createDefaultValues(rule.eventBusName, sampleEvent),
    name: rule.name,
    description: rule.description ?? '',
    enabled: rule.state === 'ENABLED',
    ruleKind: isSchedule ? 'schedule' : 'pattern',
    eventPattern: rule.eventPattern ? prettyPrintJson(rule.eventPattern) : DEFAULT_EVENT_PATTERN,
    ...(isSchedule && rule.scheduleExpression
      ? parseScheduleExpression(rule.scheduleExpression)
      : {}),
    targets:
      rule.targets.length > 0
        ? rule.targets.map((target) => ({
            key: nextTargetKey(),
            id: target.id,
            type: toTargetType(target.kind),
            arn: target.arn,
            messageGroupId: target.sqsMessageGroupId ?? '',
            roleArn: target.roleArn ?? '',
          }))
        : [createEmptyTarget()],
    tags: fromTagMap(rule.tags),
  };
}

/** rate(1 minute) needs the singular unit; the emulator rejects rate(1 minutes). */
export function buildScheduleExpression(values: RuleWizardValues): string {
  if (values.scheduleMode === 'rate') {
    const rate = values.rateValue.trim();
    const unit = rate === '1' ? values.rateUnit.slice(0, -1) : values.rateUnit;
    return `rate(${rate} ${unit})`;
  }
  const { minutes, hours, dayOfMonth, month, dayOfWeek, year } = values.cron;
  const fields = [minutes, hours, dayOfMonth, month, dayOfWeek, year].map((field) => field.trim());
  return `cron(${fields.join(' ')})`;
}

export function isScheduleAllowed(eventBusName: string): boolean {
  return eventBusName === DEFAULT_EVENT_BUS_NAME;
}

/** Returns the parsed value when the text is a JSON object, else undefined. */
export function parseJsonObject(text: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function validateRuleDetail(values: RuleWizardValues): RuleDetailErrors {
  const errors: RuleDetailErrors = {};
  const name = values.name.trim();
  if (!name) {
    errors.name = 'Enter a rule name.';
  } else if (name.length > MAX_RULE_NAME_LENGTH || !RULE_NAME_PATTERN.test(name)) {
    errors.name =
      'Rule names can have 1 to 64 characters. Valid characters are a-z, A-Z, 0-9, ' +
      'periods (.), hyphens (-) and underscores (_).';
  }
  if (values.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = 'Maximum 512 characters.';
  }
  if (!values.eventBusName) {
    errors.eventBusName = 'Choose an event bus.';
  }
  return errors;
}

export function validatePattern(values: RuleWizardValues): PatternErrors {
  const errors: PatternErrors = {};
  const pattern = parseJsonObject(values.eventPattern);
  if (!values.eventPattern.trim()) {
    errors.eventPattern = 'Enter an event pattern.';
  } else if (!pattern || Object.keys(pattern).length === 0) {
    errors.eventPattern = 'The pattern must be a JSON object with at least one field.';
  } else if (values.eventPattern.length > MAX_EVENT_PATTERN_LENGTH) {
    errors.eventPattern = 'The pattern can have up to 4096 characters.';
  }
  if (values.sampleEvent.trim() && !parseJsonObject(values.sampleEvent)) {
    errors.sampleEvent = 'The sample event must be a JSON object.';
  }
  return errors;
}

export function validateSchedule(values: RuleWizardValues): ScheduleErrors {
  const errors: ScheduleErrors = {};
  if (values.scheduleMode === 'rate') {
    const rate = values.rateValue.trim();
    if (!WHOLE_NUMBER_PATTERN.test(rate) || Number(rate) < 1) {
      errors.rateValue = 'Enter a whole number from 1.';
    }
    return errors;
  }
  const fields = Object.values(values.cron).map((field) => field.trim());
  if (fields.some((field) => !field)) {
    errors.cron = 'Enter a value for every field.';
    return errors;
  }
  const dayOfMonthIsAny = values.cron.dayOfMonth.trim() === ANY_VALUE;
  const dayOfWeekIsAny = values.cron.dayOfWeek.trim() === ANY_VALUE;
  if (dayOfMonthIsAny === dayOfWeekIsAny) {
    errors.cron = 'Exactly one of Day of month and Day of the week must be ?.';
  }
  return errors;
}

export function validateTarget(target: TargetDraft): TargetErrors {
  const errors: TargetErrors = {};
  if (!target.type) {
    errors.type = 'Choose a target type.';
    return errors;
  }
  const arn = target.arn.trim();
  if (!arn) {
    errors.arn = 'Choose or enter a target.';
  } else if (!arn.startsWith('arn:')) {
    errors.arn = 'Enter an ARN that starts with "arn:".';
  }
  if (target.type === 'sqs' && isFifoQueueName(resourceNameFromArn(arn))) {
    const groupId = target.messageGroupId.trim();
    if (!groupId) {
      errors.messageGroupId = 'Message group ID is required for FIFO queues.';
    } else if (
      groupId.length > MAX_MESSAGE_GROUP_ID_LENGTH ||
      !MESSAGE_GROUP_ID_PATTERN.test(groupId)
    ) {
      errors.messageGroupId = MESSAGE_GROUP_ID_CONSTRAINT;
    }
  }
  if (target.type === 'events') {
    const roleArn = target.roleArn.trim();
    if (!roleArn) {
      errors.roleArn = 'Enter the ARN of an execution role.';
    } else if (!roleArn.startsWith('arn:')) {
      errors.roleArn = 'Enter an ARN that starts with "arn:".';
    }
  }
  return errors;
}

export function hasErrors(errors: object): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}

export const STEP_INDEX = {
  ruleDetail: 0,
  trigger: 1,
  targets: 2,
  tags: 3,
  review: 4,
} as const;

/** Whether the values of one wizard step pass validation, so "Next" may leave it. */
export function isStepValid(stepIndex: number, values: RuleWizardValues): boolean {
  switch (stepIndex) {
    case STEP_INDEX.ruleDetail:
      return !hasErrors(validateRuleDetail(values));
    case STEP_INDEX.trigger:
      return values.ruleKind === 'pattern'
        ? !hasErrors(validatePattern(values))
        : !hasErrors(validateSchedule(values));
    case STEP_INDEX.targets:
      return (
        values.targets.length > 0 &&
        values.targets.every((target) => !hasErrors(validateTarget(target)))
      );
    case STEP_INDEX.tags:
      return !hasTagErrors(validateEventBridgeTags(values.tags));
    default:
      return true;
  }
}

function toTargetInput(target: TargetDraft): RuleTargetInput {
  const arn = target.arn.trim();
  const input: RuleTargetInput = { arn };
  if (target.id) input.id = target.id;
  if (target.type === 'sqs' && isFifoQueueName(resourceNameFromArn(arn))) {
    input.sqsMessageGroupId = target.messageGroupId.trim();
  }
  if (target.type === 'events') input.roleArn = target.roleArn.trim();
  return input;
}

/** The request body of PUT /rules/:rule; tags are the complete new set. */
export function buildRuleInput(values: RuleWizardValues): RuleInput {
  const description = values.description.trim();
  const input: RuleInput = {
    state: values.enabled ? 'ENABLED' : 'DISABLED',
    targets: values.targets.map(toTargetInput),
    tags: toTagMap(values.tags),
  };
  if (description) input.description = description;
  if (values.ruleKind === 'pattern') {
    input.eventPattern = JSON.stringify(parseJsonObject(values.eventPattern) ?? {});
  } else {
    input.scheduleExpression = buildScheduleExpression(values);
  }
  return input;
}

/** The request body of POST /rules; empty tags are left out. */
export function buildCreateRuleInput(values: RuleWizardValues): CreateRuleInput {
  const { tags, ...input } = buildRuleInput(values);
  return {
    name: values.name.trim(),
    ...input,
    ...(tags && Object.keys(tags).length > 0 ? { tags } : {}),
  };
}
