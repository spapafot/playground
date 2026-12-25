import {
  errorsOfChanges,
  type FieldTexts,
  reapplyEntries,
  reapplyFields,
} from '../../../utils/edited-form';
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
import type { CreateRuleInput, RuleDetail, RuleInput, RuleTargetInput } from '../eventbridge-types';
import { keepStoredTarget } from '../targets/keep-stored-target';
import {
  buildTargetInput,
  createEmptyTarget,
  reapplyTargetEdits,
  type RuleTargetDraft,
  type RuleTargetErrors,
  storedTargetInput,
  targetToDraft,
  type ApiDestinationEndpoints,
  validateTargetChanges,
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

/** What starts the rule. A change of one field makes sense only with the others. */
const TRIGGER_FIELDS = [
  'ruleKind',
  'eventPattern',
  'scheduleMode',
  'rateValue',
  'rateUnit',
  'cron',
] as const;

/** The user's changes, put into the rule as somebody else saved it meanwhile. */
export function reapplyRuleEdits(
  opened: RuleWizardValues,
  current: RuleWizardValues,
  reopened: RuleWizardValues,
): RuleWizardValues {
  const targets = reapplyEntries(
    opened.targets,
    current.targets,
    // The blank target that a rule without targets opens with is no target added elsewhere
    reopened.targets.filter(({ id }) => id !== undefined),
    ({ id, key }) => id ?? key,
    reapplyTargetEdits,
  );
  return {
    ...reapplyFields(opened, current, reopened, [TRIGGER_FIELDS]),
    targets: targets.length > 0 ? targets : [createEmptyTarget()],
    tags: reapplyEntries(opened.tags, current.tags, reopened.tags, ({ key }) => key.trim()),
  };
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeRule(values: RuleWizardValues): FieldTexts {
  const isPattern = values.ruleKind === 'pattern';
  return {
    Description: values.description,
    Status: values.enabled ? 'Enabled' : 'Disabled',
    'Event pattern': isPattern ? values.eventPattern : '',
    'Schedule expression': isPattern ? '' : buildScheduleExpression(values),
    ...Object.fromEntries(
      values.tags.map(({ key, value }) => [`Tag ${key.trim()}`, value || 'no value']),
    ),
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

/** Without the errors of the pattern or schedule that the rule was opened with. */
export function validateTriggerChanges(
  values: RuleWizardValues,
  opened: RuleWizardValues | undefined,
): PatternErrors & ScheduleErrors {
  const errors = values.ruleKind === 'pattern' ? validatePattern(values) : validateSchedule(values);
  return errorsOfChanges<PatternErrors & ScheduleErrors, RuleWizardValues>(errors, values, opened, {
    eventPattern: TRIGGER_FIELDS,
    rateValue: TRIGGER_FIELDS,
    cron: TRIGGER_FIELDS,
    patternSource: ['creationMethod', 'patternSource'],
    schemaForPattern: ['creationMethod', 'schemaForPattern'],
  });
}

/** One entry per target. A rule can be stored without targets, which leaves an empty first row. */
export function validateTargets(
  values: RuleWizardValues,
  opened: RuleWizardValues | undefined,
  endpoints?: ApiDestinationEndpoints,
): RuleTargetErrors[] {
  return values.targets.map((target) =>
    validateTargetChanges(target, opened?.targets, values.eventBusName, endpoints),
  );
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

/**
 * Whether the values of one wizard step pass validation, so "Next" may leave it. What a rule
 * holds since it was `opened` always passes.
 */
export function isStepValid(
  stepIndex: number,
  values: RuleWizardValues,
  opened?: RuleWizardValues,
  endpoints?: ApiDestinationEndpoints,
): boolean {
  switch (stepIndex) {
    case STEP_INDEX.ruleDetail:
      return !hasErrors(validateRuleDetail(values));
    case STEP_INDEX.trigger:
      return !hasErrors(validateTriggerChanges(values, opened));
    case STEP_INDEX.targets:
      return (
        values.targets.length > 0 &&
        values.targets.length <= MAX_TARGETS &&
        !validateTargets(values, opened, endpoints).some(hasErrors)
      );
    case STEP_INDEX.tags:
      return !hasTagErrors(validateEventBridgeTags(values.tags));
    default:
      return true;
  }
}

/**
 * The rule's settings as the wizard shows them; tags are the complete set. The empty row that a
 * rule without targets starts with is not a target.
 */
export function buildRuleInput(values: RuleWizardValues): RuleInput {
  const description = values.description.trim();
  const input: RuleInput = {
    state: values.enabled ? 'ENABLED' : 'DISABLED',
    targets: values.targets.filter(({ kind }) => kind !== null).map(buildTargetInput),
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
 * The edit to save. `opened` are the values that `rule` filled the wizard with. What the user left
 * alone goes as it is stored, as the wizard writes some settings of a target in its own way.
 */
export function buildRuleEdit(
  values: RuleWizardValues,
  opened: RuleWizardValues,
  rule: RuleDetail,
): { input: RuleInput; loaded: RuleInput } {
  const input = buildRuleInput(values);
  const openedInput = buildRuleInput(opened);
  const storedTargets = rule.targets.map(storedTargetInput);
  const withId = (targets: RuleTargetInput[], id: string | undefined) =>
    targets.find((target) => target.id !== undefined && target.id === id);
  return {
    input: {
      ...input,
      targets: input.targets.map((target) =>
        keepStoredTarget(
          withId(storedTargets, target.id),
          withId(openedInput.targets, target.id),
          target,
        ),
      ),
    },
    loaded: { ...openedInput, targets: storedTargets },
  };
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
