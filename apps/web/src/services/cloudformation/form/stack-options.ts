import { type FieldTexts, reapplyEntries, reapplyFields } from '../../../utils/edited-form';
import { getJsonErrorText, indentJson, isSameJson } from '../../../utils/json';
import {
  editableTags,
  fromTagMap,
  type TagDraft,
  toTagMap,
  validateTags,
} from '../../../utils/tags';
import type {
  RollbackConfiguration,
  RollbackTrigger,
  StackDetail,
  StackSettingsInput,
  TemplateSummary,
} from '../cloudformation-types';
import { needsDisabledRollback } from '../stack-status';

export type PolicySource = 'keep' | 'text' | 'file';

export interface PolicyFile {
  file: File;
  text: string;
}

/** The fields of "Configure stack options" of all three forms. Each form shows its own part. */
export interface StackOptions {
  tags: TagDraft[];
  /** For a stack that exists: false keeps its role. */
  changesRole: boolean;
  roleArn: string | null;
  disableRollback: boolean;
  deletesNewResources: boolean;
  /** "keep" is no policy for a new stack, and the present one for another. */
  policySource: PolicySource;
  /** The text of "Enter stack policy", which starts with the policy that the stack has. */
  stackPolicy: string;
  /** The choice of "Upload a file". */
  policyFile: PolicyFile | null;
  monitoringTime: string;
  alarmArns: string[];
  topicArns: string[];
  timeout: string;
  terminationProtection: boolean;
  includesNestedStacks: boolean;
  /** The capabilities that the user has accepted. */
  acknowledged: string[];
}

export type OptionErrors = Partial<
  Record<
    | 'role'
    | 'stackPolicy'
    | 'monitoringTime'
    | 'alarmArns'
    | 'topicArns'
    | 'timeout'
    | 'capabilities',
    string
  >
> & { tags?: Array<string | null> };

const MAX_MONITORING_MINUTES = 180;
const MAX_POLICY_LENGTH = 16_384;
export const MAX_ALARMS = 5;
export const MAX_TOPICS = 5;
const ALARM_ARN = /^arn:[\w-]+:cloudwatch:[\w-]*:\d*:alarm:.+$/;
const DEFAULT_TRIGGER_TYPE = 'AWS::CloudWatch::Alarm';
const WHOLE_NUMBER = /^\d+$/;

export const NEW_STACK_OPTIONS: StackOptions = {
  tags: [],
  changesRole: true,
  roleArn: null,
  disableRollback: false,
  deletesNewResources: false,
  policySource: 'keep',
  stackPolicy: '',
  policyFile: null,
  monitoringTime: '',
  alarmArns: [],
  topicArns: [],
  timeout: '',
  terminationProtection: false,
  includesNestedStacks: false,
  acknowledged: [],
};

/** The options that the stack has. An update sends them again, as CloudFormation expects it. */
export function toStackOptions(stack: StackDetail, stackPolicy: string | null): StackOptions {
  const { monitoringTimeInMinutes, triggers } = stack.rollbackConfiguration;
  return {
    ...NEW_STACK_OPTIONS,
    tags: fromTagMap(editableTags(stack.tags)),
    changesRole: false,
    disableRollback: needsDisabledRollback(stack),
    stackPolicy: stackPolicy ? indentJson(stackPolicy) : '',
    monitoringTime: monitoringTimeInMinutes ? String(monitoringTimeInMinutes) : '',
    alarmArns: triggers.map(({ arn }) => arn),
    topicArns: stack.notificationArns,
  };
}

function withoutBlanks(values: readonly string[]): string[] {
  return values.map((value) => value.trim()).filter(Boolean);
}

function hasRepeated(values: readonly string[]): boolean {
  return new Set(values).size < values.length;
}

function validateMinutes(text: string, minimum: number, maximum: number): string | undefined {
  if (!text.trim()) return undefined;
  const minutes = WHOLE_NUMBER.test(text.trim()) ? Number(text) : Number.NaN;
  if (minutes >= minimum && minutes <= maximum) return undefined;
  return maximum === Number.MAX_SAFE_INTEGER
    ? `Enter a whole number of minutes, ${minimum} or more.`
    : `Enter a whole number of minutes from ${minimum} to ${maximum}.`;
}

/** The policy from the source that the user chose, or null for "keep". */
export function chosenPolicy(options: StackOptions): string | null {
  if (options.policySource === 'keep') return null;
  return options.policySource === 'file' ? (options.policyFile?.text ?? '') : options.stackPolicy;
}

function validatePolicy(options: StackOptions): string | undefined {
  const policy = chosenPolicy(options);
  if (policy === null) return undefined;
  if (!policy.trim()) {
    return options.policySource === 'file'
      ? 'Choose a file with a stack policy.'
      : 'Enter a stack policy.';
  }
  if (policy.length > MAX_POLICY_LENGTH) {
    return `A stack policy can have up to ${MAX_POLICY_LENGTH} characters.`;
  }
  return getJsonErrorText(policy);
}

/** A stack keeps its role when a request names none, so "Change IAM role" needs another one. */
function validateRole({ changesRole, roleArn }: StackOptions, stack: StackDetail | null) {
  return stack && changesRole && !roleArn
    ? 'Choose a role, or "Use existing role". CloudFormation cannot take the role of a stack away.'
    : undefined;
}

function validateAlarms(alarmArns: readonly string[]): string | undefined {
  const arns = withoutBlanks(alarmArns);
  const wrong = arns.find((arn) => !ALARM_ARN.test(arn));
  if (wrong) return `${wrong} is not the ARN of a CloudWatch alarm.`;
  return hasRepeated(arns) ? 'Enter each alarm only once.' : undefined;
}

/**
 * The errors of the options. `summary` says which capabilities the template needs, and `stack` is
 * null for a new one.
 */
export function validateOptions(
  options: StackOptions,
  summary: TemplateSummary,
  stack: StackDetail | null,
): OptionErrors {
  const tagErrors = validateTags(options.tags);
  const errors: OptionErrors = {
    ...(tagErrors.some(Boolean) && { tags: tagErrors }),
    role: validateRole(options, stack),
    stackPolicy: validatePolicy(options),
    monitoringTime: validateMinutes(options.monitoringTime, 0, MAX_MONITORING_MINUTES),
    alarmArns: validateAlarms(options.alarmArns),
    topicArns: hasRepeated(withoutBlanks(options.topicArns))
      ? 'Choose each topic only once.'
      : undefined,
    timeout: validateMinutes(options.timeout, 1, Number.MAX_SAFE_INTEGER),
    capabilities: summary.capabilities.every((name) => options.acknowledged.includes(name))
      ? undefined
      : 'Select every checkbox to continue.',
  };
  return Object.fromEntries(Object.entries(errors).filter(([, error]) => error)) as OptionErrors;
}

/** A trigger keeps its type, which is another one for a composite alarm. */
export function toRollbackConfiguration(
  { monitoringTime, alarmArns }: StackOptions,
  known: readonly RollbackTrigger[],
): RollbackConfiguration {
  return {
    monitoringTimeInMinutes: monitoringTime.trim() ? Number(monitoringTime) : null,
    triggers: withoutBlanks(alarmArns).map((arn) => ({
      arn,
      type: known.find((trigger) => trigger.arn === arn)?.type ?? DEFAULT_TRIGGER_TYPE,
    })),
  };
}

/** The part of a request that the three forms share, without the parameters. */
export function toSettings(
  options: StackOptions,
  summary: TemplateSummary,
  stack?: StackDetail,
): Omit<StackSettingsInput, 'parameters' | 'clientRequestToken'> {
  return {
    tags: toTagMap(options.tags),
    capabilities: summary.capabilities.filter((name) => options.acknowledged.includes(name)),
    ...(options.changesRole && options.roleArn && { roleArn: options.roleArn }),
    notificationArns: withoutBlanks(options.topicArns),
    rollbackConfiguration: toRollbackConfiguration(
      options,
      stack?.rollbackConfiguration.triggers ?? [],
    ),
    disableRollback: options.disableRollback,
  };
}

/** The policy to send, or undefined to leave it as it is. */
export function changedPolicy(options: StackOptions, storedPolicy: string | null) {
  const policy = chosenPolicy(options);
  if (policy === null) return undefined;
  return storedPolicy !== null && isSameJson(policy, storedPolicy) ? undefined : policy;
}

/** After a refused update: the options as they are now, with what the user changed. */
export function reapplyOptions(
  opened: StackOptions,
  current: StackOptions,
  reopened: StackOptions,
): StackOptions {
  return {
    ...reapplyFields(opened, current, reopened, [
      ['changesRole', 'roleArn'],
      ['policySource', 'stackPolicy', 'policyFile'],
    ]),
    tags: reapplyEntries(opened.tags, current.tags, reopened.tags, ({ key }) => key),
    // A stack that failed meanwhile takes no other answer
    disableRollback: reopened.disableRollback || current.disableRollback,
  };
}

/** The options by their labels, to name the stored ones that a second try replaces. */
export function describeOptions(options: StackOptions): FieldTexts {
  return {
    ...Object.fromEntries(options.tags.map(({ key, value }) => [`Tag ${key}`, value])),
    'Stack policy': chosenPolicy(options) ?? options.stackPolicy,
    'Monitoring time': options.monitoringTime,
    'CloudWatch alarm ARN': withoutBlanks(options.alarmArns).join(', '),
    'SNS topic ARN': withoutBlanks(options.topicArns).join(', '),
  };
}
