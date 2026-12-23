import { DEFAULT_REGION } from '../../../../config';
import { validateKeyValueRows, validateTags, type TagDraft } from '../../../../utils/tags';
import type {
  ContainerDefinition,
  RegisterTaskDefinitionInput,
  TaskDefinition,
  Volume,
} from '../task-definitions-types';
import {
  DEFAULT_OPERATING_SYSTEM,
  DEFAULT_TASK_CPU,
  DEFAULT_TASK_MEMORY,
  memoryOptions,
} from './task-size';

/** The execution role select's "Create default role": ecsTaskExecutionRole is created on Create. */
export const CREATE_DEFAULT_ROLE = 'create-default-role';
export const MAX_CONTAINERS = 10;
export const MAX_ENVIRONMENT_FILES = 10;

const NAME_PATTERN = /^[a-zA-Z0-9_-]{1,255}$/;
// The constraint text's characters, plus "@" so an image can be named by its digest
const IMAGE_PATTERN = /^[a-zA-Z0-9_\-:./#@]{1,255}$/;
const PRIVATE_ECR_IMAGE = /\.dkr\.ecr\./;
const CPU_UNITS_PER_VCPU = 1024;
const MIB_PER_GB = 1024;
const MAX_PORT = 65535;
const MAX_IGNORED_EXIT_CODES = 50;
const RESTART_PERIOD_RANGE = { min: 60, max: 1800 };
const HEALTH_CHECK_RANGES = {
  interval: { min: 5, max: 300 },
  timeout: { min: 2, max: 60 },
  startPeriod: { min: 0, max: 300 },
  retries: { min: 1, max: 10 },
} as const;
const MIN_START_TIMEOUT = 2;
const STOP_TIMEOUT_RANGE = { min: 2, max: 120 };
const EPHEMERAL_STORAGE_RANGE = { min: 21, max: 200 };

export const NAME_CONSTRAINT =
  'Up to 255 letters (uppercase and lowercase), numbers, hyphens, and underscores are allowed.';

export type ValueType = 'value' | 'valueFrom';

export interface PortMappingDraft {
  containerPort: string;
  protocol: string;
  name: string;
  appProtocol: string;
}

export interface EnvironmentDraft {
  key: string;
  valueType: ValueType;
  value: string;
}

export interface LogOptionDraft {
  key: string;
  valueType: ValueType;
  value: string;
}

export interface DependencyDraft {
  containerName: string;
  condition: string;
}

export interface UlimitDraft {
  name: string;
  softLimit: string;
  hardLimit: string;
}

export interface HealthCheckDraft {
  command: string;
  interval: string;
  timeout: string;
  startPeriod: string;
  retries: string;
}

export interface ContainerDraft {
  /** Stable key for React lists; not sent. */
  id: string;
  name: string;
  essential: boolean;
  image: string;
  privateRegistry: boolean;
  credentialsParameter: string;
  portMappings: PortMappingDraft[];
  readonlyRootFilesystem: boolean;
  /** In vCPU, as the field asks. */
  cpu: string;
  /** In GB, as the fields ask. */
  memoryHardLimit: string;
  memorySoftLimit: string;
  environment: EnvironmentDraft[];
  environmentFiles: string[];
  logCollection: boolean;
  logOptions: LogOptionDraft[];
  restartPolicy: boolean;
  ignoredExitCodes: string;
  restartAttemptPeriod: string;
  healthCheck: HealthCheckDraft;
  dependsOn: DependencyDraft[];
  startTimeout: string;
  stopTimeout: string;
  entryPoint: string;
  command: string;
  workingDirectory: string;
  ulimits: UlimitDraft[];
  dockerLabels: TagDraft[];
  /** The members of a revision's container the form does not show; they are sent unchanged. */
  base: ContainerDefinition;
}

export interface VolumeDraft {
  name: string;
  /** The rest of a revision's volume (a host path, for example). */
  base: Volume;
}

export interface MountPointDraft {
  containerName: string;
  sourceVolume: string;
  containerPath: string;
  readOnly: boolean;
}

export interface VolumeFromDraft {
  containerName: string;
  sourceContainer: string;
  readOnly: boolean;
}

export interface TaskDefinitionFormValues {
  family: string;
  /** operatingSystemFamily/cpuArchitecture */
  operatingSystem: string;
  cpu: string;
  memory: string;
  /** A role ARN, or "" for none. */
  taskRoleArn: string;
  /** A role ARN, CREATE_DEFAULT_ROLE, or "" for none. */
  executionRole: string;
  faultInjection: boolean;
  containers: ContainerDraft[];
  ephemeralStorage: string;
  volumes: VolumeDraft[];
  mountPoints: MountPointDraft[];
  volumesFrom: VolumeFromDraft[];
  tags: TagDraft[];
  /** The registrable members of a revision the form does not show (pidMode, for example). */
  base: Partial<TaskDefinition>;
}

/** Field errors by path, for example "family" or "containers.0.image". */
export type FormErrors = Record<string, string>;

// Generated names: two words and six random characters, as the console's form opens with
const NAME_ADJECTIVES = ['lively', 'quiet', 'brave', 'calm', 'eager', 'gentle', 'swift', 'bright'];
const NAME_NOUNS = ['app', 'task', 'service', 'worker', 'job', 'web', 'api', 'batch'];
const NAME_CHARACTERS = 'abcdefghijklmnopqrstuvwxyz0123456789';
const NAME_SUFFIX_LENGTH = 6;

function pick(items: readonly string[], random: () => number): string {
  return items[Math.floor(random() * items.length)] ?? items[0] ?? '';
}

export function generateFamilyName(random: () => number = Math.random): string {
  const suffix = Array.from({ length: NAME_SUFFIX_LENGTH }, () =>
    pick([...NAME_CHARACTERS], random),
  ).join('');
  return `${pick(NAME_ADJECTIVES, random)}-${pick(NAME_NOUNS, random)}-${suffix}`;
}

export function logGroupOf(family: string): string {
  return `/ecs/${family}`;
}

/** The three keys the console fills in and keeps read-only. */
export const FIXED_LOG_OPTION_KEYS = ['awslogs-group', 'awslogs-region', 'awslogs-stream-prefix'];

function defaultLogOptions(family: string): LogOptionDraft[] {
  return [
    { key: 'awslogs-group', valueType: 'value', value: logGroupOf(family) },
    { key: 'awslogs-region', valueType: 'value', value: DEFAULT_REGION },
    { key: 'awslogs-stream-prefix', valueType: 'value', value: 'ecs' },
    { key: 'awslogs-create-group', valueType: 'value', value: 'true' },
  ];
}

const EMPTY_HEALTH_CHECK: HealthCheckDraft = {
  command: '',
  interval: '',
  timeout: '',
  startPeriod: '',
  retries: '',
};

let nextContainerId = 0;
function newContainerId(): string {
  nextContainerId += 1;
  return `container-${nextContainerId}`;
}

/** A new container: the first one is "Main" with port 80, as captured. */
export function createContainerDraft(family: string, isFirst: boolean): ContainerDraft {
  return {
    id: newContainerId(),
    name: isFirst ? 'Main' : '',
    essential: true,
    image: '',
    privateRegistry: false,
    credentialsParameter: '',
    portMappings: isFirst
      ? [{ containerPort: '80', protocol: 'tcp', name: '', appProtocol: 'http' }]
      : [],
    readonlyRootFilesystem: false,
    cpu: '',
    memoryHardLimit: '',
    memorySoftLimit: '',
    environment: [],
    environmentFiles: [],
    logCollection: true,
    logOptions: defaultLogOptions(family),
    restartPolicy: false,
    ignoredExitCodes: '',
    restartAttemptPeriod: '',
    healthCheck: { ...EMPTY_HEALTH_CHECK },
    dependsOn: [],
    startTimeout: '',
    stopTimeout: '',
    entryPoint: '',
    command: '',
    workingDirectory: '',
    ulimits: [],
    dockerLabels: [],
    base: {},
  };
}

export function createDefaultValues(family = generateFamilyName()): TaskDefinitionFormValues {
  return {
    family,
    operatingSystem: DEFAULT_OPERATING_SYSTEM,
    cpu: DEFAULT_TASK_CPU,
    memory: DEFAULT_TASK_MEMORY,
    taskRoleArn: '',
    executionRole: CREATE_DEFAULT_ROLE,
    faultInjection: false,
    containers: [createContainerDraft(family, true)],
    ephemeralStorage: '',
    volumes: [],
    mountPoints: [],
    volumesFrom: [],
    tags: [],
    base: {},
  };
}

/** A new family name also moves the log groups that still follow the old one. */
export function renameFamily(
  values: TaskDefinitionFormValues,
  family: string,
): TaskDefinitionFormValues {
  const oldGroup = logGroupOf(values.family);
  return {
    ...values,
    family,
    containers: values.containers.map((container) => ({
      ...container,
      logOptions: container.logOptions.map((option) =>
        option.key === 'awslogs-group' && option.value === oldGroup
          ? { ...option, value: logGroupOf(family) }
          : option,
      ),
    })),
  };
}

// ---------- Form values to the RegisterTaskDefinition request ----------

function optionalNumber(text: string): number | undefined {
  return text.trim() === '' ? undefined : Number(text);
}

function unitsFromQuantity(text: string, unitsPerQuantity: number): number | undefined {
  const quantity = optionalNumber(text);
  return quantity === undefined ? undefined : Math.round(quantity * unitsPerQuantity);
}

/** "sh,-c" to ["sh", "-c"]; blank pieces are dropped. */
export function splitCommaList(text: string): string[] {
  return text
    .split(',')
    .map((piece) => piece.trim())
    .filter((piece) => piece !== '');
}

function nonEmpty<Item>(items: Item[]): Item[] | undefined {
  return items.length === 0 ? undefined : items;
}

/** The default port name the placeholder suggests: container name, port and protocol. */
export function defaultPortName(containerName: string, mapping: PortMappingDraft): string {
  return `${containerName.toLowerCase()}-${mapping.containerPort}-${mapping.protocol}`;
}

function toLogConfiguration(container: ContainerDraft): ContainerDefinition['logConfiguration'] {
  if (!container.logCollection) {
    // A revision's other log driver (not offered by the form) stays as it was
    const baseConfiguration = container.base.logConfiguration;
    return baseConfiguration?.logDriver === 'awslogs' ? undefined : baseConfiguration;
  }
  const valueRows = container.logOptions.filter((option) => option.valueType === 'value');
  const secretRows = container.logOptions.filter((option) => option.valueType === 'valueFrom');
  return {
    logDriver: 'awslogs',
    options: Object.fromEntries(valueRows.map((option) => [option.key.trim(), option.value])),
    secretOptions: nonEmpty(
      secretRows.map((option) => ({ name: option.key.trim(), valueFrom: option.value })),
    ),
  };
}

function toHealthCheck(draft: HealthCheckDraft): ContainerDefinition['healthCheck'] {
  if (draft.command.trim() === '') return undefined;
  return {
    command: splitCommaList(draft.command),
    interval: optionalNumber(draft.interval),
    timeout: optionalNumber(draft.timeout),
    startPeriod: optionalNumber(draft.startPeriod),
    retries: optionalNumber(draft.retries),
  };
}

function toContainerDefinition(
  container: ContainerDraft,
  values: TaskDefinitionFormValues,
): ContainerDefinition {
  const plainVariables = container.environment.filter((row) => row.valueType === 'value');
  const secretVariables = container.environment.filter((row) => row.valueType === 'valueFrom');
  const mountPoints = values.mountPoints.filter((row) => row.containerName === container.name);
  const volumesFrom = values.volumesFrom.filter((row) => row.containerName === container.name);
  return {
    ...container.base,
    name: container.name.trim(),
    image: container.image.trim(),
    essential: container.essential,
    repositoryCredentials: container.privateRegistry
      ? { credentialsParameter: container.credentialsParameter.trim() }
      : undefined,
    portMappings: container.portMappings.map((mapping) => ({
      containerPort: Number(mapping.containerPort),
      protocol: mapping.protocol,
      name: mapping.name.trim() || defaultPortName(container.name.trim(), mapping),
      // App protocols describe TCP traffic only
      appProtocol:
        mapping.protocol === 'tcp' && mapping.appProtocol ? mapping.appProtocol : undefined,
    })),
    readonlyRootFilesystem: container.readonlyRootFilesystem || undefined,
    cpu: unitsFromQuantity(container.cpu, CPU_UNITS_PER_VCPU),
    memory: unitsFromQuantity(container.memoryHardLimit, MIB_PER_GB),
    memoryReservation: unitsFromQuantity(container.memorySoftLimit, MIB_PER_GB),
    environment: nonEmpty(
      plainVariables.map((row) => ({ name: row.key.trim(), value: row.value })),
    ),
    secrets: nonEmpty(
      secretVariables.map((row) => ({ name: row.key.trim(), valueFrom: row.value.trim() })),
    ),
    environmentFiles: nonEmpty(
      container.environmentFiles.map((value) => ({ value: value.trim(), type: 's3' })),
    ),
    logConfiguration: toLogConfiguration(container),
    restartPolicy: container.restartPolicy
      ? {
          enabled: true,
          ignoredExitCodes: nonEmpty(splitCommaList(container.ignoredExitCodes).map(Number)),
          restartAttemptPeriod: optionalNumber(container.restartAttemptPeriod),
        }
      : undefined,
    healthCheck: toHealthCheck(container.healthCheck),
    dependsOn: nonEmpty(
      container.dependsOn.map((row) => ({
        containerName: row.containerName,
        condition: row.condition,
      })),
    ),
    startTimeout: optionalNumber(container.startTimeout),
    stopTimeout: optionalNumber(container.stopTimeout),
    entryPoint: nonEmpty(splitCommaList(container.entryPoint)),
    command: nonEmpty(splitCommaList(container.command)),
    workingDirectory: container.workingDirectory.trim() || undefined,
    ulimits: nonEmpty(
      container.ulimits.map((row) => ({
        name: row.name,
        softLimit: Number(row.softLimit),
        hardLimit: Number(row.hardLimit),
      })),
    ),
    dockerLabels:
      container.dockerLabels.length === 0
        ? undefined
        : Object.fromEntries(
            container.dockerLabels.map((label) => [label.key.trim(), label.value]),
          ),
    mountPoints: nonEmpty(
      mountPoints.map((row) => ({
        sourceVolume: row.sourceVolume,
        containerPath: row.containerPath.trim(),
        readOnly: row.readOnly,
      })),
    ),
    volumesFrom: nonEmpty(
      volumesFrom.map((row) => ({ sourceContainer: row.sourceContainer, readOnly: row.readOnly })),
    ),
  };
}

/** Drops the members left undefined, so a request or JSON text holds only what is set. */
function withoutUndefined<Item extends object>(item: Item): Item {
  return JSON.parse(JSON.stringify(item)) as Item;
}

/**
 * The RegisterTaskDefinition request for the form. executionRoleArn is the resolved role (the
 * default role is created first). Fargate and awsvpc are fixed: the form offers nothing else.
 */
export function toRegisterInput(
  values: TaskDefinitionFormValues,
  executionRoleArn: string | undefined,
): RegisterTaskDefinitionInput {
  const [operatingSystemFamily, cpuArchitecture] = values.operatingSystem.split('/');
  const storage = optionalNumber(values.ephemeralStorage);
  return withoutUndefined({
    ...values.base,
    family: values.family.trim(),
    requiresCompatibilities: ['FARGATE'],
    networkMode: 'awsvpc',
    runtimePlatform: { operatingSystemFamily, cpuArchitecture },
    cpu: values.cpu,
    memory: values.memory,
    taskRoleArn: values.taskRoleArn || undefined,
    executionRoleArn,
    enableFaultInjection: values.faultInjection || undefined,
    ephemeralStorage: storage === undefined ? undefined : { sizeInGiB: storage },
    volumes: nonEmpty(
      values.volumes.map((volume) => ({ ...volume.base, name: volume.name.trim() })),
    ),
    containerDefinitions: values.containers.map((container) =>
      toContainerDefinition(container, values),
    ),
    tags: nonEmpty(values.tags.map((tag) => ({ key: tag.key.trim(), value: tag.value }))),
  });
}

/** Whether Fargate needs an execution role for what the form holds (the emulator checks it). */
export function needsExecutionRole(values: TaskDefinitionFormValues): boolean {
  return values.containers.some(
    (container) =>
      container.logCollection ||
      container.privateRegistry ||
      PRIVATE_ECR_IMAGE.test(container.image) ||
      container.environment.some((row) => row.valueType === 'valueFrom'),
  );
}

// ---------- A described revision to form values ----------

/** RegisterTaskDefinition members the form shows; the rest of a revision travels in base. */
const MODELED_TASK_MEMBERS = new Set([
  'family',
  'requiresCompatibilities',
  'networkMode',
  'runtimePlatform',
  'cpu',
  'memory',
  'taskRoleArn',
  'executionRoleArn',
  'enableFaultInjection',
  'ephemeralStorage',
  'volumes',
  'containerDefinitions',
]);

/** RegisterTaskDefinition takes these besides the modeled ones. */
const OTHER_REGISTRABLE_MEMBERS = [
  'placementConstraints',
  'pidMode',
  'ipcMode',
  'proxyConfiguration',
  'inferenceAccelerators',
];

const MODELED_CONTAINER_MEMBERS = new Set([
  'name',
  'image',
  'essential',
  'repositoryCredentials',
  'portMappings',
  'readonlyRootFilesystem',
  'cpu',
  'memory',
  'memoryReservation',
  'environment',
  'secrets',
  'environmentFiles',
  'logConfiguration',
  'restartPolicy',
  'healthCheck',
  'dependsOn',
  'startTimeout',
  'stopTimeout',
  'entryPoint',
  'command',
  'workingDirectory',
  'ulimits',
  'dockerLabels',
  'mountPoints',
  'volumesFrom',
]);

function quantityText(units: number | undefined, unitsPerQuantity: number): string {
  return units ? String(units / unitsPerQuantity) : '';
}

function numberText(value: number | undefined): string {
  return value === undefined ? '' : String(value);
}

function fromContainerDefinition(definition: ContainerDefinition): ContainerDraft {
  const base: ContainerDefinition = Object.fromEntries(
    Object.entries(definition).filter(([member]) => !MODELED_CONTAINER_MEMBERS.has(member)),
  );
  const logConfiguration = definition.logConfiguration;
  const isAwsLogs = logConfiguration?.logDriver === 'awslogs';
  if (logConfiguration && !isAwsLogs) base.logConfiguration = logConfiguration;
  return {
    id: newContainerId(),
    name: definition.name ?? '',
    essential: definition.essential ?? true,
    image: definition.image ?? '',
    privateRegistry: definition.repositoryCredentials !== undefined,
    credentialsParameter: definition.repositoryCredentials?.credentialsParameter ?? '',
    portMappings: (definition.portMappings ?? []).map((mapping) => ({
      containerPort: numberText(mapping.containerPort),
      protocol: mapping.protocol ?? 'tcp',
      name: mapping.name ?? '',
      appProtocol: mapping.appProtocol ?? '',
    })),
    readonlyRootFilesystem: definition.readonlyRootFilesystem ?? false,
    cpu: quantityText(definition.cpu, CPU_UNITS_PER_VCPU),
    memoryHardLimit: quantityText(definition.memory, MIB_PER_GB),
    memorySoftLimit: quantityText(definition.memoryReservation, MIB_PER_GB),
    environment: [
      ...(definition.environment ?? []).map((pair) => ({
        key: pair.name ?? '',
        valueType: 'value' as const,
        value: pair.value ?? '',
      })),
      ...(definition.secrets ?? []).map((secret) => ({
        key: secret.name ?? '',
        valueType: 'valueFrom' as const,
        value: secret.valueFrom ?? '',
      })),
    ],
    environmentFiles: (definition.environmentFiles ?? []).map((file) => file.value ?? ''),
    logCollection: isAwsLogs,
    logOptions: isAwsLogs
      ? [
          ...Object.entries(logConfiguration?.options ?? {}).map(([key, value]) => ({
            key,
            valueType: 'value' as const,
            value,
          })),
          ...(logConfiguration?.secretOptions ?? []).map((secret) => ({
            key: secret.name ?? '',
            valueType: 'valueFrom' as const,
            value: secret.valueFrom ?? '',
          })),
        ]
      : defaultLogOptions(''),
    restartPolicy: definition.restartPolicy?.enabled ?? false,
    ignoredExitCodes: (definition.restartPolicy?.ignoredExitCodes ?? []).join(', '),
    restartAttemptPeriod: numberText(definition.restartPolicy?.restartAttemptPeriod),
    healthCheck: {
      command: (definition.healthCheck?.command ?? []).join(', '),
      interval: numberText(definition.healthCheck?.interval),
      timeout: numberText(definition.healthCheck?.timeout),
      startPeriod: numberText(definition.healthCheck?.startPeriod),
      retries: numberText(definition.healthCheck?.retries),
    },
    dependsOn: (definition.dependsOn ?? []).map((dependency) => ({
      containerName: dependency.containerName ?? '',
      condition: dependency.condition ?? 'START',
    })),
    startTimeout: numberText(definition.startTimeout),
    stopTimeout: numberText(definition.stopTimeout),
    entryPoint: (definition.entryPoint ?? []).join(','),
    command: (definition.command ?? []).join(','),
    workingDirectory: definition.workingDirectory ?? '',
    ulimits: (definition.ulimits ?? []).map((ulimit) => ({
      name: ulimit.name ?? '',
      softLimit: numberText(ulimit.softLimit),
      hardLimit: numberText(ulimit.hardLimit),
    })),
    dockerLabels: Object.entries(definition.dockerLabels ?? {}).map(([key, value]) => ({
      key,
      value,
    })),
    base,
  };
}

/** The form prefilled from a revision, for Create new revision. */
export function fromTaskDefinition(
  taskDefinition: TaskDefinition,
  tags: Record<string, string>,
): TaskDefinitionFormValues {
  const family = taskDefinition.family ?? '';
  const containers = taskDefinition.containerDefinitions ?? [];
  const platform = taskDefinition.runtimePlatform;
  const cpu = taskDefinition.cpu ?? DEFAULT_TASK_CPU;
  const memory = taskDefinition.memory ?? memoryOptions(cpu, '')[0]?.value ?? DEFAULT_TASK_MEMORY;
  const base = Object.fromEntries(
    OTHER_REGISTRABLE_MEMBERS.flatMap((member) =>
      taskDefinition[member] === undefined ? [] : [[member, taskDefinition[member]]],
    ),
  );
  return {
    family,
    operatingSystem: platform?.operatingSystemFamily
      ? `${platform.operatingSystemFamily}/${platform.cpuArchitecture ?? 'X86_64'}`
      : DEFAULT_OPERATING_SYSTEM,
    cpu,
    memory,
    taskRoleArn: taskDefinition.taskRoleArn ?? '',
    executionRole: taskDefinition.executionRoleArn ?? '',
    faultInjection: taskDefinition.enableFaultInjection ?? false,
    containers: containers.map((definition) => {
      const draft = fromContainerDefinition(definition);
      return draft.logCollection ? draft : { ...draft, logOptions: defaultLogOptions(family) };
    }),
    ephemeralStorage: numberText(taskDefinition.ephemeralStorage?.sizeInGiB),
    volumes: (taskDefinition.volumes ?? []).map((volume) => ({
      name: volume.name ?? '',
      base: volume,
    })),
    mountPoints: containers.flatMap((definition) =>
      (definition.mountPoints ?? []).map((mountPoint) => ({
        containerName: definition.name ?? '',
        sourceVolume: mountPoint.sourceVolume ?? '',
        containerPath: mountPoint.containerPath ?? '',
        readOnly: mountPoint.readOnly ?? false,
      })),
    ),
    volumesFrom: containers.flatMap((definition) =>
      (definition.volumesFrom ?? []).map((volumeFrom) => ({
        containerName: definition.name ?? '',
        sourceContainer: volumeFrom.sourceContainer ?? '',
        readOnly: volumeFrom.readOnly ?? false,
      })),
    ),
    tags: Object.entries(tags).map(([key, value]) => ({ key, value })),
    base,
  };
}

// ---------- JSON mode ----------

/** Members DescribeTaskDefinition adds that RegisterTaskDefinition does not take. */
const READ_ONLY_MEMBERS = [
  'taskDefinitionArn',
  'revision',
  'status',
  'requiresAttributes',
  'compatibilities',
  'registeredAt',
  'registeredBy',
  'deregisteredAt',
  'deleteRequestedAt',
];

/** A revision as RegisterTaskDefinition JSON: no read-only members, tags as key/value pairs. */
export function toRegistrableJson(
  taskDefinition: TaskDefinition,
  tags: Record<string, string>,
): Record<string, unknown> {
  const registrable = Object.fromEntries(
    Object.entries(taskDefinition).filter(
      ([member]) => MODELED_TASK_MEMBERS.has(member) || OTHER_REGISTRABLE_MEMBERS.includes(member),
    ),
  );
  const tagList = Object.entries(tags).map(([key, value]) => ({ key, value }));
  return tagList.length === 0 ? registrable : { ...registrable, tags: tagList };
}

export type ParsedJson =
  { input: RegisterTaskDefinitionInput; error?: undefined } | { input?: undefined; error: string };

/** The editor text as a request; read-only members of a pasted revision are dropped. */
export function parseTaskDefinitionJson(text: string): ParsedJson {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return { error: `Invalid JSON: ${error instanceof Error ? error.message : String(error)}` };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { error: 'Enter the task definition as a JSON object.' };
  }
  const registrable = Object.fromEntries(
    Object.entries(parsed).filter(([member]) => !READ_ONLY_MEMBERS.includes(member)),
  );
  if (typeof registrable.family !== 'string' || !Array.isArray(registrable.containerDefinitions)) {
    return { error: 'The task definition needs a "family" and "containerDefinitions".' };
  }
  return { input: registrable as RegisterTaskDefinitionInput };
}

// ---------- Validation ----------

function isInteger(text: string): boolean {
  return /^-?\d+$/.test(text.trim());
}

function isPositiveNumber(text: string): boolean {
  const value = Number(text);
  return text.trim() !== '' && Number.isFinite(value) && value > 0;
}

function rangeError(
  text: string,
  range: { min: number; max: number },
  message: string,
): string | undefined {
  if (text.trim() === '') return undefined;
  const value = Number(text);
  return isInteger(text) && value >= range.min && value <= range.max ? undefined : message;
}

function validateContainer(
  container: ContainerDraft,
  index: number,
  values: TaskDefinitionFormValues,
  errors: FormErrors,
): void {
  const path = `containers.${index}`;
  const name = container.name.trim();
  if (!NAME_PATTERN.test(name)) {
    errors[`${path}.name`] = name === '' ? 'Enter a container name.' : NAME_CONSTRAINT;
  } else if (
    values.containers.some((other, otherIndex) => otherIndex < index && other.name.trim() === name)
  ) {
    errors[`${path}.name`] = 'Container names must be unique within a task definition.';
  }
  const image = container.image.trim();
  if (!IMAGE_PATTERN.test(image)) {
    errors[`${path}.image`] =
      image === ''
        ? 'Enter an image URI.'
        : 'Up to 255 letters (uppercase and lowercase), numbers, hyphens, underscores, colons, periods, forward slashes, and number signs are allowed.';
  }
  if (container.privateRegistry && container.credentialsParameter.trim() === '') {
    errors[`${path}.credentialsParameter`] = 'Enter the ARN or name of a Secrets Manager secret.';
  }
  container.portMappings.forEach((mapping, mappingIndex) => {
    const port = Number(mapping.containerPort);
    if (!isInteger(mapping.containerPort) || port < 1 || port > MAX_PORT) {
      errors[`${path}.portMappings.${mappingIndex}`] = 'Enter a port from 1 to 65535.';
    }
  });
  validateResourceLimits(container, path, values, errors);
  container.environment.forEach((row, rowIndex) => {
    if (row.key.trim() === '') errors[`${path}.environment.${rowIndex}`] = 'Enter a key.';
  });
  container.environmentFiles.forEach((file, fileIndex) => {
    if (!file.trim().startsWith('arn:')) {
      errors[`${path}.environmentFiles.${fileIndex}`] = 'Enter the Amazon S3 ARN of the file.';
    }
  });
  if (container.logCollection) {
    container.logOptions.forEach((option, optionIndex) => {
      if (option.key.trim() === '') errors[`${path}.logOptions.${optionIndex}`] = 'Enter a key.';
    });
  }
  validateRestartPolicy(container, path, errors);
  validateHealthCheck(container.healthCheck, path, errors);
  container.dependsOn.forEach((dependency, dependencyIndex) => {
    const isOtherContainer = values.containers.some(
      (other) => other !== container && other.name.trim() === dependency.containerName,
    );
    if (!isOtherContainer) {
      errors[`${path}.dependsOn.${dependencyIndex}`] = 'Choose another container of this task.';
    }
  });
  const startError = rangeError(
    container.startTimeout,
    { min: MIN_START_TIMEOUT, max: Number.MAX_SAFE_INTEGER },
    'Start timeout must be a natural number greater than or equal to 2.',
  );
  if (startError) errors[`${path}.startTimeout`] = startError;
  const stopError = rangeError(
    container.stopTimeout,
    STOP_TIMEOUT_RANGE,
    'Stop timeout must be a natural number between 2 and 120.',
  );
  if (stopError) errors[`${path}.stopTimeout`] = stopError;
  container.ulimits.forEach((ulimit, ulimitIndex) => {
    const isValid =
      ulimit.name !== '' &&
      isInteger(ulimit.softLimit) &&
      isInteger(ulimit.hardLimit) &&
      Number(ulimit.softLimit) <= Number(ulimit.hardLimit);
    if (!isValid) {
      errors[`${path}.ulimits.${ulimitIndex}`] =
        'Choose a limit and enter whole numbers, with the soft limit at most the hard limit.';
    }
  });
  // Docker labels are not AWS tags: only empty and repeated keys are refused
  validateKeyValueRows(container.dockerLabels).forEach((message, labelIndex) => {
    if (message) errors[`${path}.dockerLabels.${labelIndex}`] = message;
  });
}

function validateResourceLimits(
  container: ContainerDraft,
  path: string,
  values: TaskDefinitionFormValues,
  errors: FormErrors,
): void {
  const taskVcpu = Number(values.cpu) / CPU_UNITS_PER_VCPU;
  const taskGb = Number(values.memory) / MIB_PER_GB;
  if (container.cpu.trim() !== '') {
    if (!isPositiveNumber(container.cpu)) errors[`${path}.cpu`] = 'Enter a number of vCPU.';
    else if (Number(container.cpu) > taskVcpu)
      errors[`${path}.cpu`] = 'The container CPU must not exceed the task CPU.';
  }
  if (container.memoryHardLimit.trim() !== '') {
    if (!isPositiveNumber(container.memoryHardLimit))
      errors[`${path}.memoryHardLimit`] = 'Enter a number of GB.';
    else if (Number(container.memoryHardLimit) > taskGb)
      errors[`${path}.memoryHardLimit`] = 'The hard limit must not exceed the task memory.';
  }
  if (container.memorySoftLimit.trim() !== '') {
    const hardLimit = Number(container.memoryHardLimit || taskGb);
    if (!isPositiveNumber(container.memorySoftLimit))
      errors[`${path}.memorySoftLimit`] = 'Enter a number of GB.';
    else if (Number(container.memorySoftLimit) > hardLimit)
      errors[`${path}.memorySoftLimit`] = 'The soft limit must not exceed the hard limit.';
  }
}

function validateRestartPolicy(container: ContainerDraft, path: string, errors: FormErrors): void {
  if (!container.restartPolicy) return;
  const codes = splitCommaList(container.ignoredExitCodes);
  if (codes.some((code) => !isInteger(code)) || codes.length > MAX_IGNORED_EXIT_CODES) {
    errors[`${path}.ignoredExitCodes`] =
      'Ignored exit codes must be integers separated by commas (,). The maximum number of exit codes is 50.';
  }
  const periodError = rangeError(
    container.restartAttemptPeriod,
    RESTART_PERIOD_RANGE,
    'Attempt reset period must be an integer between 60 and 1800.',
  );
  if (periodError) errors[`${path}.restartAttemptPeriod`] = periodError;
}

function validateHealthCheck(draft: HealthCheckDraft, path: string, errors: FormErrors): void {
  const hasSettings = [draft.interval, draft.timeout, draft.startPeriod, draft.retries].some(
    (text) => text.trim() !== '',
  );
  if (draft.command.trim() === '') {
    if (hasSettings) errors[`${path}.healthCheck.command`] = 'Enter the health check command.';
    return;
  }
  const messages = {
    interval: 'Enter an interval from 5 to 300 seconds.',
    timeout: 'Enter a timeout from 2 to 60 seconds.',
    startPeriod: 'Enter a start period from 0 to 300 seconds.',
    retries: 'Enter from 1 to 10 retries.',
  };
  for (const field of ['interval', 'timeout', 'startPeriod', 'retries'] as const) {
    const error = rangeError(draft[field], HEALTH_CHECK_RANGES[field], messages[field]);
    if (error) errors[`${path}.healthCheck.${field}`] = error;
  }
}

/** Every field error of the form; empty when the form can be sent. */
export function validateForm(values: TaskDefinitionFormValues, executionRole: string): FormErrors {
  const errors: FormErrors = {};
  if (!NAME_PATTERN.test(values.family.trim())) {
    errors.family =
      values.family.trim() === '' ? 'Enter a task definition family name.' : NAME_CONSTRAINT;
  }
  if (executionRole === '' && needsExecutionRole(values)) {
    errors.executionRole =
      'Choose a task execution role. AWS Fargate needs one for log collection, secrets, private registry authentication and Amazon ECR images.';
  }
  values.containers.forEach((container, index) =>
    validateContainer(container, index, values, errors),
  );
  if (!values.containers.some((container) => container.essential)) {
    errors.containers = 'Each task definition must have at least one essential container.';
  }
  const storageError = rangeError(
    values.ephemeralStorage,
    EPHEMERAL_STORAGE_RANGE,
    'To specify a custom amount of ephemeral storage, specify a value between 21 GiB up to a maximum of 200 GiB.',
  );
  if (storageError) errors.ephemeralStorage = storageError;
  values.volumes.forEach((volume, index) => {
    const name = volume.name.trim();
    const isRepeated = values.volumes.some(
      (other, otherIndex) => otherIndex < index && other.name.trim() === name,
    );
    if (!NAME_PATTERN.test(name) || isRepeated) {
      errors[`volumes.${index}`] = isRepeated ? 'Volume names must be unique.' : NAME_CONSTRAINT;
    } else if (
      volume.base.configuredAtLaunch &&
      values.volumes.slice(0, index).some((other) => other.base.configuredAtLaunch)
    ) {
      errors[`volumes.${index}`] = 'Only one volume can be configured at deployment.';
    }
  });
  const containerNames = values.containers.map((container) => container.name.trim());
  const volumeNames = values.volumes.map((volume) => volume.name.trim());
  values.mountPoints.forEach((mountPoint, index) => {
    const isValid =
      containerNames.includes(mountPoint.containerName) &&
      volumeNames.includes(mountPoint.sourceVolume) &&
      mountPoint.containerPath.trim().startsWith('/');
    if (!isValid) {
      errors[`mountPoints.${index}`] =
        'Choose a container and a volume, and enter an absolute container path.';
    }
  });
  values.volumesFrom.forEach((volumeFrom, index) => {
    const isValid =
      containerNames.includes(volumeFrom.containerName) &&
      containerNames.includes(volumeFrom.sourceContainer) &&
      volumeFrom.containerName !== volumeFrom.sourceContainer;
    if (!isValid) errors[`volumesFrom.${index}`] = 'Choose two different containers.';
  });
  validateTags(values.tags).forEach((message, index) => {
    if (message) errors[`tags.${index}`] = message;
  });
  return errors;
}
