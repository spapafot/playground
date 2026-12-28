import {
  type ServiceRoleChoice,
  serviceRoleError,
  suggestRoleName,
} from '../../../components/service-role';
import { isSameValue } from '../../../utils/changed-fields';
import { errorsOfChanges, type FieldTexts, replacedValues } from '../../../utils/edited-form';
import { isFifoQueueName } from '../eventbridge-format';
import { resourceNameFromArn } from '../../resource-pages';
import { inputTemplateError } from '../event-pattern/input-transformer';
import type { RuleTarget, RuleTargetInput, TargetInput, TargetKind } from '../eventbridge-types';
import { formatRoleChoice } from '../service-roles/format-role-choice';
import { arnError } from '../targets/arn-error';
import {
  buildDeliverySettings,
  DEFAULT_DELIVERY_SETTINGS,
  type DeliverySettingsDraft,
  type DeliverySettingsErrors,
  deliverySettingsToDraft,
  describeDelivery,
  validateDeliverySettings,
} from '../targets/delivery-settings';
import {
  buildEcsTask,
  describeEcsTask,
  type EcsTaskDraft,
  type EcsTaskErrors,
  ecsTaskToDraft,
  EMPTY_ECS_TASK,
  validateEcsTask,
} from '../targets/ecs-task-model';

export const ROLE_NAME_PREFIX = 'Amazon_EventBridge_Invoke';
const MAX_INPUT_LENGTH = 8192;
const MAX_MESSAGE_GROUP_ID_LENGTH = 128;
const MESSAGE_GROUP_ID_PATTERN = /^[A-Za-z0-9!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]{1,128}$/;
const ID_PUNCTUATION = '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~';
const JSON_INDENT = 2;

export const MESSAGE_GROUP_ID_CONSTRAINT =
  'Message group ID must be 1 to 128 characters. Valid characters are a-z, A-Z, 0-9, and ' +
  `punctuation (${ID_PUNCTUATION}).`;

/** The targets that the wizard offers, in the order of its list. */
export const RULE_TARGET_KINDS: readonly TargetKind[] = [
  'execute-api',
  'logs',
  'codebuild',
  'codepipeline',
  'ecs',
  'events',
  'api-destination',
  'firehose',
  'glue',
  'kinesis',
  'lambda',
  'sns',
  'sqs',
  'states',
  'ssm',
];

/** The rule may also reach these through their resource policy, so a role is a choice. */
const KINDS_WITHOUT_A_ROLE: readonly TargetKind[] = [
  'sqs',
  'sns',
  'lambda',
  'logs',
  'execute-api',
  'other',
];

export type TargetInputType = 'event' | TargetInput['type'];

export interface KeyValueDraft {
  key: string;
  value: string;
}

export interface TargetHttpDraft {
  /** Comma-separated, as typed. */
  pathParameters: string;
  headers: KeyValueDraft[];
  queryStrings: KeyValueDraft[];
}

export interface RuleTargetDraft {
  /** Stable React key; not sent to the API. */
  key: string;
  /** The target's ID on the rule; kept when editing, left for the API to fill when new. */
  id?: string;
  kind: TargetKind | null;
  arn: string;
  messageGroupId: string;
  partitionKeyPath: string;
  ecsTask: EcsTaskDraft;
  http: TargetHttpDraft;
  inputType: TargetInputType;
  inputPath: string;
  /** JSON text. */
  constantInput: string;
  /** JSON text of an object that names the values the template uses. */
  inputPaths: string;
  inputTemplate: string;
  delivery: DeliverySettingsDraft;
  /** Only a choice for the kinds that can do without a role. */
  usesRole: boolean;
  role: ServiceRoleChoice;
}

export interface RuleTargetErrors {
  kind?: string;
  arn?: string;
  messageGroupId?: string;
  role?: string;
  ecsTask?: EcsTaskErrors;
  pathParameters?: string;
  headers?: string;
  queryStrings?: string;
  inputPath?: string;
  constantInput?: string;
  inputPaths?: string;
  inputTemplate?: string;
  delivery?: DeliverySettingsErrors;
}

let targetKeyCounter = 0;

function nextTargetKey(): string {
  targetKeyCounter += 1;
  return `target-${targetKeyCounter}`;
}

export function createEmptyTarget(): RuleTargetDraft {
  return {
    key: nextTargetKey(),
    kind: null,
    arn: '',
    messageGroupId: '',
    partitionKeyPath: '',
    ecsTask: EMPTY_ECS_TASK,
    http: { pathParameters: '', headers: [], queryStrings: [] },
    inputType: 'event',
    inputPath: '',
    constantInput: '',
    inputPaths: '',
    inputTemplate: '',
    delivery: DEFAULT_DELIVERY_SETTINGS,
    usesRole: false,
    role: { mode: 'new', roleName: suggestRoleName(ROLE_NAME_PREFIX) },
  };
}

function toKeyValues(entries: Record<string, string>): KeyValueDraft[] {
  return Object.entries(entries).map(([key, value]) => ({ key, value }));
}

function inputToDraft(input: TargetInput | null): Partial<RuleTargetDraft> {
  if (!input) return {};
  switch (input.type) {
    case 'path':
      return { inputType: 'path', inputPath: input.path };
    case 'constant':
      return { inputType: 'constant', constantInput: input.text };
    case 'transformer':
      return {
        inputType: 'transformer',
        inputPaths: JSON.stringify(input.paths, null, JSON_INDENT),
        inputTemplate: input.template,
      };
  }
}

export function targetToDraft(target: RuleTarget): RuleTargetDraft {
  return {
    ...createEmptyTarget(),
    id: target.id,
    kind: target.kind,
    arn: target.arn,
    messageGroupId: target.sqsMessageGroupId ?? '',
    partitionKeyPath: target.kinesisPartitionKeyPath ?? '',
    ecsTask: ecsTaskToDraft(target.ecsTask),
    ...(target.http
      ? {
          http: {
            pathParameters: target.http.pathParameters.join(', '),
            headers: toKeyValues(target.http.headers),
            queryStrings: toKeyValues(target.http.queryStrings),
          },
        }
      : {}),
    ...inputToDraft(target.input),
    delivery: deliverySettingsToDraft(target),
    ...(target.roleArn
      ? { usesRole: true, role: { mode: 'existing', roleArn: target.roleArn } }
      : {}),
  };
}

export function needsRole(kind: TargetKind | null): boolean {
  return kind !== null && !KINDS_WITHOUT_A_ROLE.includes(kind);
}

export function hasRole(target: RuleTargetDraft): boolean {
  return needsRole(target.kind) || target.usesRole;
}

export function isFifoTarget({ kind, arn }: RuleTargetDraft): boolean {
  return kind === 'sqs' && isFifoQueueName(resourceNameFromArn(arn.trim()));
}

/** Requests to an API carry parameters; the body is the input of the target. */
export function takesHttpParameters(kind: TargetKind | null): boolean {
  return kind === 'execute-api' || kind === 'api-destination';
}

function parseInputPaths(text: string): Record<string, string> | null {
  if (!text.trim()) return {};
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
    const entries = Object.entries(value);
    const arePaths = entries.every(([, path]) => typeof path === 'string' && path.startsWith('$'));
    return arePaths ? (Object.fromEntries(entries) as Record<string, string>) : null;
  } catch {
    return null;
  }
}

function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

function validateInput(target: RuleTargetDraft): RuleTargetErrors {
  if (target.inputType === 'path' && !target.inputPath.trim().startsWith('$')) {
    return { inputPath: 'Enter a path that starts with "$", for example $.detail.' };
  }
  if (target.inputType === 'constant') {
    const text = target.constantInput.trim();
    if (!text || !isJson(text)) return { constantInput: 'Enter valid JSON.' };
    if (text.length > MAX_INPUT_LENGTH) {
      return { constantInput: `Use up to ${MAX_INPUT_LENGTH} characters.` };
    }
  }
  if (target.inputType !== 'transformer') return {};
  const errors: RuleTargetErrors = {};
  const inputPaths = parseInputPaths(target.inputPaths);
  if (!inputPaths) {
    errors.inputPaths =
      'Enter a JSON object of names and paths, for example {"id": "$.detail.id"}.';
  }
  if (!target.inputTemplate.trim()) errors.inputTemplate = 'Enter a template.';
  else if (target.inputTemplate.length > MAX_INPUT_LENGTH) {
    errors.inputTemplate = `Use up to ${MAX_INPUT_LENGTH} characters.`;
  } else if (inputPaths) {
    // PutTargets runs after the rule is created, so a template it refuses is caught here
    errors.inputTemplate = inputTemplateError(target.inputTemplate, Object.keys(inputPaths));
  }
  return errors;
}

/** Entries are sent as an object, so a name can occur only once. */
export function keyValuesError(entries: KeyValueDraft[]): string | undefined {
  const keys = entries.map(({ key }) => key.trim());
  if (keys.some((key) => !key)) return 'Enter a name for every entry, or remove it.';
  return new Set(keys).size === keys.length ? undefined : 'Use each name only once.';
}

/** API destination ARN to its endpoint, for the "*" parts that take path parameters. */
export type ApiDestinationEndpoints = ReadonlyMap<string, string>;

const NO_ENDPOINTS: ApiDestinationEndpoints = new Map();
const WILDCARD = '*';
/** arn:aws:execute-api:<region>:<account>:<api id>/<stage>/<method>/<path> */
const EXECUTE_API_PATH_START = 3;

function countWildcards(text: string): number {
  return text.split(WILDCARD).length - 1;
}

/** The "*" parts of the path the target calls; null when the path isn't known. */
function pathWildcardCount(
  target: RuleTargetDraft,
  endpoints: ApiDestinationEndpoints,
): number | null {
  const arn = target.arn.trim();
  if (target.kind === 'execute-api') {
    const resource = arn.split(':').slice(5).join(':');
    return countWildcards(resource.split('/').slice(EXECUTE_API_PATH_START).join('/'));
  }
  const endpoint = endpoints.get(arn);
  if (target.kind !== 'api-destination' || endpoint === undefined) return null;
  try {
    return countWildcards(decodeURI(new URL(endpoint).pathname));
  } catch {
    return null;
  }
}

function pathParametersError(
  target: RuleTargetDraft,
  endpoints: ApiDestinationEndpoints,
): string | undefined {
  const wildcards = pathWildcardCount(target, endpoints);
  const values = target.http.pathParameters.split(',').filter((value) => value.trim() !== '');
  if (wildcards === null || values.length <= wildcards) return undefined;
  if (wildcards === 0) return 'The path has no * part, so leave the path parameters empty.';
  const parts = wildcards === 1 ? 'one * part' : `${wildcards} * parts`;
  return `The path has ${parts}. Enter one value for each, at most ${wildcards}.`;
}

function validateHttp(
  target: RuleTargetDraft,
  endpoints: ApiDestinationEndpoints,
): RuleTargetErrors {
  if (!takesHttpParameters(target.kind)) return {};
  return {
    pathParameters: pathParametersError(target, endpoints),
    headers: keyValuesError(target.http.headers),
    queryStrings: keyValuesError(target.http.queryStrings),
  };
}

function messageGroupIdError(target: RuleTargetDraft): string | undefined {
  if (!isFifoTarget(target)) return undefined;
  const groupId = target.messageGroupId.trim();
  if (!groupId) return 'Message group ID is required for FIFO queues.';
  const isValid =
    groupId.length <= MAX_MESSAGE_GROUP_ID_LENGTH && MESSAGE_GROUP_ID_PATTERN.test(groupId);
  return isValid ? undefined : MESSAGE_GROUP_ID_CONSTRAINT;
}

function targetArnError(target: RuleTargetDraft, eventBusName: string): string | undefined {
  const isOwnBus =
    target.kind === 'events' && resourceNameFromArn(target.arn.trim()) === eventBusName;
  if (isOwnBus) return 'Choose another event bus than the one of this rule.';
  return arnError(target.arn, 'Choose or enter a target.');
}

function hasEntries(errors: object): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}

/** Only the settings with an error are in the result. */
export function validateTarget(
  target: RuleTargetDraft,
  eventBusName: string,
  endpoints: ApiDestinationEndpoints = NO_ENDPOINTS,
): RuleTargetErrors {
  if (!target.kind) return { kind: 'Choose a target type.' };
  const ecsTask = target.kind === 'ecs' ? validateEcsTask(target.ecsTask) : {};
  const delivery = validateDeliverySettings(target.delivery);
  const errors: RuleTargetErrors = {
    arn: targetArnError(target, eventBusName),
    messageGroupId: messageGroupIdError(target),
    role: (hasRole(target) ? serviceRoleError(target.role) : null) ?? undefined,
    ecsTask: hasEntries(ecsTask) ? ecsTask : undefined,
    delivery: hasEntries(delivery) ? delivery : undefined,
    ...validateHttp(target, endpoints),
    ...validateInput(target),
  };
  return Object.fromEntries(
    Object.entries(errors).filter(([, error]) => error !== undefined),
  ) as RuleTargetErrors;
}

const INPUT_FIELDS = [
  'inputType',
  'inputPath',
  'constantInput',
  'inputPaths',
  'inputTemplate',
] as const;
const HTTP_ERROR_SOURCES = ['kind', 'arn', 'http'] as const;
const TARGET_ERROR_SOURCES = {
  arn: ['kind', 'arn'],
  messageGroupId: ['kind', 'arn', 'messageGroupId'],
  role: ['kind', 'usesRole', 'role'],
  ecsTask: ['kind', 'ecsTask'],
  pathParameters: HTTP_ERROR_SOURCES,
  headers: HTTP_ERROR_SOURCES,
  queryStrings: HTTP_ERROR_SOURCES,
  inputPath: INPUT_FIELDS,
  constantInput: INPUT_FIELDS,
  inputPaths: INPUT_FIELDS,
  inputTemplate: INPUT_FIELDS,
} as const;

/** The errors of a target's changes since the wizard was opened with `openedTargets`. */
export function validateTargetChanges(
  target: RuleTargetDraft,
  openedTargets: readonly RuleTargetDraft[] | undefined,
  eventBusName: string,
  endpoints?: ApiDestinationEndpoints,
): RuleTargetErrors {
  const opened = openedTargets?.find(({ key }) => key === target.key);
  const errors = validateTarget(target, eventBusName, endpoints);
  return errorsOfChanges(errors, target, opened, TARGET_ERROR_SOURCES);
}

/**
 * A target after somebody else changed the rule. Its settings belong to its resource, so a target
 * that the user changed stays as a whole.
 */
export function reapplyTargetEdits(
  opened: RuleTargetDraft,
  current: RuleTargetDraft,
  reopened: RuleTargetDraft,
): RuleTargetDraft {
  return isSameValue(opened, current) ? reopened : { ...current, key: reopened.key };
}

function describeInput(target: RuleTargetDraft): string {
  switch (target.inputType) {
    case 'event':
      return 'Matched events';
    case 'path':
      return target.inputPath;
    case 'constant':
      return target.constantInput;
    case 'transformer':
      return `${target.inputPaths} ${target.inputTemplate}`;
  }
}

function describeKeyValues(entries: KeyValueDraft[]): string {
  return entries.map(({ key, value }) => `${key}=${value}`).join(', ');
}

function describeTarget(target: RuleTargetDraft): FieldTexts {
  return {
    'Execution role': hasRole(target) ? formatRoleChoice(target.role) : '',
    'Target input': describeInput(target),
    'Message group ID': target.messageGroupId,
    'Partition key path': target.partitionKeyPath,
    'Path parameters': target.http.pathParameters,
    'Header parameters': describeKeyValues(target.http.headers),
    'Query string parameters': describeKeyValues(target.http.queryStrings),
    ...describeDelivery(target.delivery),
    ...(target.kind === 'ecs' ? describeEcsTask(target.ecsTask) : {}),
  };
}

/** What the next save does with a target that somebody else changed. */
function changedTargetNote(
  opened: RuleTargetDraft,
  stored: RuleTargetDraft,
  shown: RuleTargetDraft | undefined,
): string[] {
  const isReplaced = stored.arn !== opened.arn;
  const change = isReplaced
    ? `The target ${opened.arn} was replaced with ${stored.arn}.`
    : `The target ${opened.arn} was changed.`;
  if (!shown) return [`${change} Saving again removes it.`];
  if (isReplaced && shown.arn !== stored.arn) {
    return [`${change} Saving again puts ${shown.arn} in its place.`];
  }
  const replaced = replacedValues(
    describeTarget(opened),
    describeTarget(stored),
    describeTarget(shown),
  );
  if (replaced.length === 0) return [];
  const settings = replaced.map(({ label, text }) => `${label}: ${text || 'none'}`).join('; ');
  return [`${change} Saving again replaces these stored settings: ${settings}.`];
}

/**
 * After a refused save: the targets that somebody else added, removed, replaced or changed since
 * the rule was `opened`, and what the next save does with them.
 */
export function targetNotes(
  opened: readonly RuleTargetDraft[],
  stored: readonly RuleTargetDraft[],
  shown: readonly RuleTargetDraft[],
): string[] {
  const withId = (targets: readonly RuleTargetDraft[], id: string | undefined) =>
    targets.find((target) => target.id !== undefined && target.id === id);
  const added = stored
    .filter(({ id }) => id !== undefined && !withId(opened, id))
    .map(({ arn }) => `The target ${arn} was added.`);
  const others = opened.flatMap((target) => {
    const now = withId(stored, target.id);
    const inForm = withId(shown, target.id);
    if (now) return changedTargetNote(target, now, inForm);
    return target.id !== undefined && inForm
      ? [`The target ${target.arn} was removed. Saving again adds it again.`]
      : [];
  });
  return [...added, ...others];
}

/** The target of a stored rule, in the shape that a save takes. */
export function storedTargetInput(target: RuleTarget): RuleTargetInput {
  return {
    id: target.id,
    arn: target.arn,
    roleArn: target.roleArn ?? undefined,
    input: target.input ?? undefined,
    sqsMessageGroupId: target.sqsMessageGroupId ?? undefined,
    kinesisPartitionKeyPath: target.kinesisPartitionKeyPath ?? undefined,
    ecsTask: target.ecsTask ?? undefined,
    http: target.http ?? undefined,
    maximumRetryAttempts: target.maximumRetryAttempts,
    maximumEventAgeInSeconds: target.maximumEventAgeInSeconds,
    deadLetterQueueArn: target.deadLetterQueueArn ?? undefined,
  };
}

/** Whether one of the settings in the collapsed section has an error, so it must open. */
export function hasAdditionalSettingsError(errors: RuleTargetErrors): boolean {
  return hasEntries([
    errors.inputPath,
    errors.constantInput,
    errors.inputPaths,
    errors.inputTemplate,
    errors.delivery,
  ]);
}

export function toKeyValueRecord(entries: KeyValueDraft[]): Record<string, string> {
  return Object.fromEntries(entries.map(({ key, value }) => [key.trim(), value]));
}

function buildInput(target: RuleTargetDraft): TargetInput | null {
  switch (target.inputType) {
    case 'event':
      return null;
    case 'path':
      return { type: 'path', path: target.inputPath.trim() };
    case 'constant':
      return { type: 'constant', text: target.constantInput.trim() };
    case 'transformer':
      return {
        type: 'transformer',
        paths: parseInputPaths(target.inputPaths) ?? {},
        template: target.inputTemplate,
      };
  }
}

/** Call it only with a draft that has no errors. A new role has no ARN yet and is left out. */
export function buildTargetInput(target: RuleTargetDraft): RuleTargetInput {
  const input = buildInput(target);
  const partitionKeyPath = target.partitionKeyPath.trim();
  const roleArn = target.role.mode === 'existing' ? target.role.roleArn : null;
  return {
    ...(target.id ? { id: target.id } : {}),
    arn: target.arn.trim(),
    ...(hasRole(target) && roleArn ? { roleArn } : {}),
    ...(input ? { input } : {}),
    ...(isFifoTarget(target) ? { sqsMessageGroupId: target.messageGroupId.trim() } : {}),
    ...(target.kind === 'kinesis' && partitionKeyPath
      ? { kinesisPartitionKeyPath: partitionKeyPath }
      : {}),
    ...(target.kind === 'ecs' ? { ecsTask: buildEcsTask(target.ecsTask) } : {}),
    ...(takesHttpParameters(target.kind)
      ? {
          http: {
            pathParameters: target.http.pathParameters
              .split(',')
              .map((value) => value.trim())
              .filter((value) => value !== ''),
            headers: toKeyValueRecord(target.http.headers),
            queryStrings: toKeyValueRecord(target.http.queryStrings),
          },
        }
      : {}),
    ...buildDeliverySettings(target.delivery),
  };
}
