import { editableTags, fromTagMap, type TagDraft, validateTags } from '../../../utils/tags';
import { type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import type {
  LogLevel,
  StateMachineDetail,
  StateMachineSettings,
  StateMachineType,
} from '../stepfunctions-types';

const MAX_NAME_LENGTH = 80;
const MAX_ROLE_NAME_LENGTH = 64;
const ROLE_SUFFIX_LENGTH = 9;
const NAME_PATTERN = /^[\w-]{1,80}$/;
const ROLE_ARN_PATTERN = /^arn:[^:]+:iam::\d{12}:role\/\S+$/;
const LOG_GROUP_NAME_PATTERN = /^[\w.\-/#]{1,512}$/;
/** State machines of the CLI can have names with characters that IAM or CloudWatch refuse. */
const NOT_IN_ROLE_NAMES = /[^\w+=,.@-]/g;
const NOT_IN_LOG_GROUP_NAMES = /[^\w.\-/#]/g;
const COPY_SUFFIX = '-copy';

export const NAME_RULE =
  'Must be 1-80 characters. Can use alphanumeric characters, dashes, and underscores.';

/** What the console starts a blank state machine with. */
export const BLANK_DEFINITION = `{
  "Comment": "A description of my state machine",
  "StartAt": "",
  "States": {},
  "QueryLanguage": "JSONata"
}`;

export type RoleChoice =
  | { kind: 'new' }
  /** One of the roles in the list. */
  | { kind: 'listed'; roleArn: string }
  | { kind: 'typed'; roleArn: string };

export interface EditorValues {
  name: string;
  type: StateMachineType;
  definition: string;
  role: RoleChoice;
  logLevel: LogLevel;
  /** Null for the name that follows the state machine's, or none while logging is off. */
  logGroupName: string | null;
  includesExecutionData: boolean;
  isTracingEnabled: boolean;
  /** Only when a state machine is created, like the tags. */
  publishesVersion: boolean;
  usesCustomerKey: boolean;
  kmsKeyId: string;
  tags: TagDraft[];
}

export function blankValues(): EditorValues {
  return {
    name: 'MyStateMachine',
    type: 'STANDARD',
    definition: BLANK_DEFINITION,
    role: { kind: 'new' },
    logLevel: 'OFF',
    logGroupName: null,
    includesExecutionData: false,
    isTracingEnabled: false,
    publishesVersion: false,
    usesCustomerKey: false,
    kmsKeyId: '',
    tags: [],
  };
}

export function valuesOf(stateMachine: StateMachineDetail): EditorValues {
  const { logging } = stateMachine;
  return {
    name: stateMachine.name,
    type: stateMachine.type === 'EXPRESS' ? 'EXPRESS' : 'STANDARD',
    definition: stateMachine.definition,
    role: { kind: 'typed', roleArn: stateMachine.roleArn },
    logLevel: logging.level,
    logGroupName: logging.logGroupName,
    includesExecutionData: logging.includesExecutionData,
    isTracingEnabled: stateMachine.isTracingEnabled,
    publishesVersion: false,
    usesCustomerKey: stateMachine.kmsKeyId !== null,
    kmsKeyId: stateMachine.kmsKeyId ?? '',
    tags: fromTagMap(editableTags(stateMachine.tags)),
  };
}

/** For "Copy to new": the definition and every setting under a new name, without the tags. */
export function copyOf(stateMachine: StateMachineDetail): EditorValues {
  const name = stateMachine.name.slice(0, MAX_NAME_LENGTH - COPY_SUFFIX.length);
  return { ...valuesOf(stateMachine), name: `${name}${COPY_SUFFIX}`, tags: [] };
}

/**
 * The console logs the executions of a new Express state machine unless the user says otherwise,
 * because Step Functions keeps no history of them.
 */
export function withType(values: EditorValues, type: StateMachineType): EditorValues {
  if (type === values.type) return values;
  const isExpress = type === 'EXPRESS';
  const hasDefaultLogging = values.logLevel === (isExpress ? 'OFF' : 'ALL');
  if (!hasDefaultLogging || values.logGroupName !== null) return { ...values, type };
  return {
    ...values,
    type,
    logLevel: isExpress ? 'ALL' : 'OFF',
    includesExecutionData: isExpress,
  };
}

export function newRoleSuffix(): string {
  return Math.random()
    .toString(36)
    .slice(2, 2 + ROLE_SUFFIX_LENGTH);
}

/** "StepFunctions-MyStateMachine-role-a1b2c3d4e", with a long name cut to what IAM takes. */
export function newRoleName(stateMachineName: string, suffix: string): string {
  const [start, end] = ['StepFunctions-', `-role-${suffix}`];
  const maxLength = MAX_ROLE_NAME_LENGTH - start.length - end.length;
  const name = stateMachineName.replace(NOT_IN_ROLE_NAMES, '-').slice(0, maxLength);
  return `${start}${name}${end}`;
}

function defaultLogGroupName(stateMachineName: string): string {
  return `/aws/vendedlogs/states/${stateMachineName.replace(NOT_IN_LOG_GROUP_NAMES, '-')}-Logs`;
}

/** The log group that the form shows and a save uses. */
export function logGroupNameOf({ name, logGroupName }: EditorValues): string {
  return logGroupName ?? defaultLogGroupName(name);
}

/** What the values store, with the ARN of the chosen role or of the one that was made. */
export function toSettings(values: EditorValues, roleArn: string): StateMachineSettings {
  const isOff = values.logLevel === 'OFF';
  return {
    definition: values.definition,
    roleArn,
    logging: {
      level: values.logLevel,
      includesExecutionData: values.includesExecutionData,
      logGroupName: isOff ? values.logGroupName : logGroupNameOf(values),
    },
    isTracingEnabled: values.isTracingEnabled,
    kmsKeyId: values.usesCustomerKey ? values.kmsKeyId.trim() : null,
  };
}

export interface EditorErrors {
  name?: string;
  definition?: string;
  roleArn?: string;
  logGroupName?: string;
  kmsKeyId?: string;
  tags?: Array<string | null>;
}

export function editorErrors(values: EditorValues): EditorErrors {
  const { role } = values;
  const isLogGroupUsed = values.logLevel !== 'OFF';
  return {
    name: NAME_PATTERN.test(values.name) ? undefined : NAME_RULE,
    definition: values.definition.trim() ? undefined : 'Enter a definition.',
    roleArn:
      role.kind === 'new' || ROLE_ARN_PATTERN.test(role.roleArn)
        ? undefined
        : 'Must be a valid role ARN',
    logGroupName:
      isLogGroupUsed && !LOG_GROUP_NAME_PATTERN.test(logGroupNameOf(values))
        ? 'Enter up to 512 letters, numbers and the characters . _ - / #'
        : undefined,
    kmsKeyId:
      values.usesCustomerKey && !values.kmsKeyId.trim()
        ? 'Choose a key or enter its ARN.'
        : undefined,
    tags: validateTags(values.tags),
  };
}

/** Whether the Config tab has something to correct. */
export function hasConfigErrors(errors: EditorErrors): boolean {
  const { name, roleArn, logGroupName, kmsKeyId, tags = [] } = errors;
  return [name, roleArn, logGroupName, kmsKeyId, ...tags].some(Boolean);
}

/** The user's changes in the state that another save left. */
export function reapplyChanges(
  opened: EditorValues,
  current: EditorValues,
  reopened: EditorValues,
): EditorValues {
  return reapplyFields(opened, current, reopened, [
    ['logLevel', 'logGroupName', 'includesExecutionData'],
    ['usesCustomerKey', 'kmsKeyId'],
  ]);
}

/** What the fields say, so that a refused save can name the stored values that it replaces. */
export function describeValues(values: EditorValues): FieldTexts {
  const isLogging = values.logLevel !== 'OFF';
  return {
    Definition: values.definition,
    'Execution role': values.role.kind === 'new' ? 'Create new role' : values.role.roleArn,
    'Log level': values.logLevel,
    'CloudWatch log group': isLogging ? logGroupNameOf(values) : '',
    'Include execution data': values.includesExecutionData ? 'Yes' : 'No',
    'X-Ray tracing': values.isTracingEnabled ? 'Enabled' : 'Disabled',
    'Customer managed key': values.usesCustomerKey ? values.kmsKeyId : '',
  };
}
