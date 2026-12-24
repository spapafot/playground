import { editableTags, fromTagMap, type TagDraft, toTagMap } from '../../../utils/tags';
import { prettyPrintJson } from '../eventbridge-format';
import { DEFAULT_EVENT_BUS_NAME } from '../eventbridge-paths';
import { hasTagErrors, validateEventBridgeTags } from '../eventbridge-tags';
import {
  DEFAULT_PATTERN_FORM,
  type EventPatternDraft,
  type EventPatternErrors,
} from '../event-pattern/event-pattern-draft';
import {
  buildCron,
  buildRate,
  type CronFields,
  cronError,
  DEFAULT_CRON,
  DEFAULT_RATE,
  parseCron,
  parseRate,
  rateError,
  type RateUnit,
} from '../schedule-expression/schedule-expression';
import type { CreateRuleInput, RuleDetail, RuleInput } from '../eventbridge-types';
import {
  buildTargetInput,
  createEmptyTarget,
  type RuleTargetDraft,
  targetToDraft,
  type ApiDestinationEndpoints,
  validateTarget,
} from './rule-target-model';

export const MAX_TARGETS = 5;
const MAX_RULE_NAME_LENGTH = 64;
const MAX_DESCRIPTION_LENGTH = 512;
const MAX_EVENT_PATTERN_LENGTH = 4096;
const RULE_NAME_PATTERN = /^[A-Za-z0-9._-]+$/;
const JSON_INDENT = 2;
export const DEFAULT_EVENT_PATTERN = JSON.stringify(
  { source: ['my.application'] },
  null,
  JSON_INDENT,
);

export type RuleKind = 'pattern' | 'schedule';
export type ScheduleMode = 'rate' | 'cron';
export interface RuleWizardValues extends EventPatternDraft {
  name: string;
  description: string;
  eventBusName: string;
  enabled: boolean;
  ruleKind: RuleKind;
  scheduleMode: ScheduleMode;
  rateValue: string;
  rateUnit: RateUnit;
  cron: CronFields;
  targets: RuleTargetDraft[];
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

export type PatternErrors = EventPatternErrors;

export interface ScheduleErrors {
  rateValue?: string;
  cron?: string;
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
    ...DEFAULT_PATTERN_FORM,
    scheduleMode: 'rate',
    rateValue: DEFAULT_RATE.value,
    rateUnit: DEFAULT_RATE.unit,
    cron: { ...DEFAULT_CRON },
    targets: [createEmptyTarget()],
    tags: [],
  };
}

/** Reads a schedule expression back into the form; unknown shapes keep the defaults. */
export function parseScheduleExpression(
  expression: string,
): Pick<RuleWizardValues, 'scheduleMode' | 'rateValue' | 'rateUnit' | 'cron'> {
  const rate = parseRate(expression) ?? DEFAULT_RATE;
  const cron = parseCron(expression);
  return {
    scheduleMode: cron ? 'cron' : 'rate',
    rateValue: rate.value,
    rateUnit: rate.unit,
    cron: cron ?? { ...DEFAULT_CRON },
  };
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
    targets: rule.targets.length > 0 ? rule.targets.map(targetToDraft) : [createEmptyTarget()],
    tags: fromTagMap(editableTags(rule.tags)),
  };
}

export function buildScheduleExpression(values: RuleWizardValues): string {
  return values.scheduleMode === 'rate'
    ? buildRate({ value: values.rateValue, unit: values.rateUnit })
    : buildCron(values.cron);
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

export function validatePattern(values: EventPatternDraft): PatternErrors {
  const errors: PatternErrors = {};
  if (values.creationMethod === 'form' && !values.patternSource) {
    errors.patternSource = 'Choose an AWS service.';
  }
  if (values.creationMethod === 'schema' && !values.schemaForPattern) {
    errors.schemaForPattern = 'Choose a schema.';
  }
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
  return values.scheduleMode === 'rate'
    ? { rateValue: rateError({ value: values.rateValue, unit: values.rateUnit }) }
    : { cron: cronError(values.cron) };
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
export function isStepValid(
  stepIndex: number,
  values: RuleWizardValues,
  endpoints?: ApiDestinationEndpoints,
): boolean {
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
        values.targets.every(
          (target) => !hasErrors(validateTarget(target, values.eventBusName, endpoints)),
        )
      );
    case STEP_INDEX.tags:
      return !hasTagErrors(validateEventBridgeTags(values.tags));
    default:
      return true;
  }
}

/** The rule's settings as the wizard shows them; tags are the complete set. */
export function buildRuleInput(values: RuleWizardValues): RuleInput {
  const description = values.description.trim();
  const input: RuleInput = {
    state: values.enabled ? 'ENABLED' : 'DISABLED',
    targets: values.targets.map(buildTargetInput),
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

/**
 * What the wizard would send for an untouched rule: the API saves the difference from it. The
 * empty row that a rule without targets starts with is not a target.
 */
export function buildLoadedRule(initialValues: RuleWizardValues): RuleInput {
  const targets = initialValues.targets.filter(({ id }) => id !== undefined);
  return buildRuleInput({ ...initialValues, targets });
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
