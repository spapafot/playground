import { changedFields } from '../../../../utils/changed-fields';
import { type FieldTexts, reapplyEntries, reapplyFields } from '../../../../utils/edited-form';
import {
  type DurationValue,
  durationToSeconds,
  secondsToDuration,
  type TimeUnit,
} from '../../../../utils/duration';
import { capacityProviderId } from '../../capacity-providers/capacity-format';
import {
  describeNetwork,
  type NetworkValues,
  networkValues,
  PUBLIC_NETWORK,
  toNetwork,
  validateNetwork,
} from '../../components/network-values';
import {
  describeServiceRole,
  type ServiceRoleChoice,
  serviceRoleError,
  type WithRole,
} from '../../components/service-role';
import { editsOf, storedStates } from '../../components/stored-values';
import { NO_VPC_ERRORS, type VpcErrors } from '../../components/vpc-values';
import { formatServerProtocol } from '../runtime-format';
import type {
  AgentRuntime,
  AgentRuntimeConfigurationInput,
  CreateAgentRuntimeInput,
  EnvironmentVariableChanges,
  FileSystem,
  ServerProtocol,
  UpdateAgentRuntimeInput,
} from '../runtime-types';
import {
  type AgentSourceErrors,
  type AgentSourceValues,
  agentSourceValues,
  describeAgentSource,
  NO_SOURCE_ERRORS,
  toAgentSource,
  validateAgentSource,
} from './agent-source';
import { describeFileSystems } from './file-systems';
import {
  describeInboundAuth,
  type InboundAuthErrors,
  type InboundAuthValues,
  inboundAuthValues,
  NO_INBOUND_AUTH_ERRORS,
  toAuthorizerInput,
  validateInboundAuth,
} from './inbound-auth';
import {
  allowedPortsError,
  describePorts,
  portEntries,
  type PortEntry,
  type ServerAddressValues,
  serverAddressValues,
  serverPathError,
  serverPortError,
  toPortRanges,
  toServerAddress,
} from './server-ports';

export const MAX_DESCRIPTION_LENGTH = 4096;
export const MAX_ENDPOINT_DESCRIPTION_LENGTH = 256;
export const MAX_ENVIRONMENT_VARIABLES = 50;
const MAX_VARIABLE_KEY_LENGTH = 100;
const MAX_VARIABLE_VALUE_LENGTH = 5000;
const MIN_LIFECYCLE_SECONDS = 60;
/** 14 days. */
export const MAX_LIFECYCLE_SECONDS = 1_209_600;
export const LIFECYCLE_UNITS = ['seconds', 'minutes', 'hours'] as const satisfies TimeUnit[];
/** The service's own defaults, which the form shows: 15 minutes and 8 hours. */
const DEFAULT_IDLE_TIMEOUT_SECONDS = 900;
const DEFAULT_MAX_LIFETIME_SECONDS = 28_800;

// AgentCore's rule for agent and endpoint names
const NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/;

export const NAME_CONSTRAINT =
  'Up to 48 characters. Start with a letter and use letters, numbers and underscores (_).';
const SUFFIX_LENGTH = 5;

function randomSuffix(): string {
  return Math.random()
    .toString(36)
    .slice(2, 2 + SUFFIX_LENGTH);
}

/** The names that the console suggests, for example "hosted_agent_udbfe". */
export function suggestAgentName(): string {
  return `hosted_agent_${randomSuffix()}`;
}

export function suggestAgentRoleName(): string {
  return `AmazonBedrockAgentCoreRuntimeDefaultServiceRole-${randomSuffix()}`;
}

export interface EnvironmentVariableDraft {
  key: string;
  value: string;
}

export type ComputeType = 'MICRO_VMS' | 'INSTANCES';

export interface AgentFormValues extends ServerAddressValues {
  name: string;
  description: string;
  platformVersion: string;
  computeType: ComputeType;
  /** For the compute type INSTANCES. */
  capacityProviderArn: string;
  source: AgentSourceValues;
  role: ServiceRoleChoice;
  network: NetworkValues;
  serverProtocol: ServerProtocol;
  hasRemoteAccess: boolean;
  allowedPorts: PortEntry[];
  fileSystems: FileSystem[];
  authorizer: InboundAuthValues;
  environmentVariables: EnvironmentVariableDraft[];
  idleSessionTimeout: DurationValue;
  maxLifetime: DurationValue;
}

export interface AgentFormErrors {
  name: string | null;
  description: string | null;
  capacityProviderArn: string | null;
  source: AgentSourceErrors;
  role: string | null;
  network: VpcErrors;
  authorizer: InboundAuthErrors;
  serverPort: string | null;
  serverPath: string | null;
  allowedPorts: string | null;
  /** One entry per row: the error under its key, or null. */
  variableKeys: (string | null)[];
  variableValues: (string | null)[];
  idleSessionTimeout: string | null;
  maxLifetime: string | null;
}

function lifecycleValue(seconds: number | null): DurationValue {
  return seconds === null
    ? { amount: '', unit: 'minutes' }
    : secondsToDuration(seconds, LIFECYCLE_UNITS);
}

export function initialAgentValues(name: string, defaultRoleName: string): AgentFormValues {
  return {
    name,
    description: '',
    platformVersion: 'V1',
    computeType: 'MICRO_VMS',
    capacityProviderArn: '',
    source: agentSourceValues(null),
    role: { mode: 'new', roleName: defaultRoleName },
    network: PUBLIC_NETWORK,
    serverProtocol: 'HTTP',
    ...serverAddressValues('HTTP'),
    hasRemoteAccess: false,
    allowedPorts: [],
    fileSystems: [],
    authorizer: inboundAuthValues(null),
    environmentVariables: [],
    idleSessionTimeout: lifecycleValue(DEFAULT_IDLE_TIMEOUT_SECONDS),
    maxLifetime: lifecycleValue(DEFAULT_MAX_LIFETIME_SECONDS),
  };
}

function toVariableDrafts(variables: Readonly<Record<string, string>>): EnvironmentVariableDraft[] {
  return Object.entries(variables).map(([key, value]) => ({ key, value }));
}

/** The update form starts from the latest version, with its role chosen. */
export function agentValuesFrom(runtime: AgentRuntime): AgentFormValues {
  const protocol = (runtime.serverProtocol ?? 'HTTP') as ServerProtocol;
  return {
    name: runtime.name,
    description: runtime.description ?? '',
    platformVersion: runtime.platformVersion ?? 'V1',
    computeType: runtime.capacityProviderArn ? 'INSTANCES' : 'MICRO_VMS',
    capacityProviderArn: runtime.capacityProviderArn ?? '',
    source: agentSourceValues(runtime),
    role: { mode: 'existing', roleArn: runtime.roleArn },
    network: networkValues(runtime),
    serverProtocol: protocol,
    ...serverAddressValues(protocol, runtime.serverPort, runtime.serverPath),
    hasRemoteAccess: runtime.allowedPorts.length > 0,
    allowedPorts: portEntries(runtime.allowedPorts),
    fileSystems: runtime.fileSystems,
    authorizer: inboundAuthValues(runtime.jwt),
    environmentVariables: toVariableDrafts(runtime.environmentVariables),
    idleSessionTimeout: lifecycleValue(runtime.idleSessionTimeoutSeconds),
    maxLifetime: lifecycleValue(runtime.maxLifetimeSeconds),
  };
}

/** Null when the name is valid; used for agents and endpoints, which share AgentCore's rule. */
export function nameError(name: string, emptyMessage: string): string | null {
  if (!name) return emptyMessage;
  if (!NAME_PATTERN.test(name)) {
    return 'Start with a letter and use only letters, numbers and underscores, up to 48 characters.';
  }
  return null;
}

function descriptionError(description: string): string | null {
  return description.length > MAX_DESCRIPTION_LENGTH
    ? 'The description can have up to 4,096 characters.'
    : null;
}

/** The keys to save. A stored key can have a space at its start or end, which has to stay. */
function variableKeys(
  variables: readonly EnvironmentVariableDraft[],
  storedKeys: readonly string[],
): string[] {
  return variables.map(({ key }) => (storedKeys.includes(key) ? key : key.trim()));
}

function variableKeyErrors(keys: readonly string[]): (string | null)[] {
  return keys.map((key, index) => {
    if (!key) return 'Enter a key.';
    if (key.length > MAX_VARIABLE_KEY_LENGTH) return 'Use up to 100 characters.';
    return keys.indexOf(key) < index ? 'Keys must be unique.' : null;
  });
}

function variableErrors(
  variables: readonly EnvironmentVariableDraft[],
  storedKeys: readonly string[] = [],
): Pick<AgentFormErrors, 'variableKeys' | 'variableValues'> {
  return {
    variableKeys: variableKeyErrors(variableKeys(variables, storedKeys)),
    variableValues: variables.map((variable) =>
      variable.value.length > MAX_VARIABLE_VALUE_LENGTH ? 'Use up to 5,000 characters.' : null,
    ),
  };
}

function lifecycleError(value: DurationValue): string | null {
  const seconds = durationToSeconds(value);
  if (seconds === null) return 'Enter a whole number.';
  if (seconds < MIN_LIFECYCLE_SECONDS) return 'Enter at least 1 minute.';
  return seconds > MAX_LIFECYCLE_SECONDS ? 'Enter at most 14 days (336 hours).' : null;
}

function toSeconds(value: DurationValue): number {
  return durationToSeconds(value) ?? 0;
}

function sessionTimeErrors(
  values: AgentFormValues,
): Pick<AgentFormErrors, 'idleSessionTimeout' | 'maxLifetime'> {
  const idleSessionTimeout = lifecycleError(values.idleSessionTimeout);
  const maxLifetime = lifecycleError(values.maxLifetime);
  const isTooLong =
    !idleSessionTimeout &&
    !maxLifetime &&
    toSeconds(values.idleSessionTimeout) > toSeconds(values.maxLifetime);
  return {
    idleSessionTimeout: isTooLong ? 'Enter at most the runtime lifecycle.' : idleSessionTimeout,
    maxLifetime,
  };
}

export function runsOnInstances({ computeType }: Pick<AgentFormValues, 'computeType'>): boolean {
  return computeType === 'INSTANCES';
}

/**
 * The form shows no port and no network for instances, as the capacity provider has its own
 * network. What was entered before that choice must not be saved.
 */
function shownValues(values: AgentFormValues): AgentFormValues {
  return runsOnInstances(values)
    ? {
        ...values,
        ...serverAddressValues(values.serverProtocol),
        hasRemoteAccess: false,
        network: PUBLIC_NETWORK,
      }
    : values;
}

export function validateAgentForm(entered: AgentFormValues): AgentFormErrors {
  const values = shownValues(entered);
  return {
    name: nameError(values.name, 'Enter an agent name.'),
    description: descriptionError(values.description),
    capacityProviderArn:
      runsOnInstances(values) && !values.capacityProviderArn ? 'Choose a capacity provider.' : null,
    source: validateAgentSource(values.source),
    role: serviceRoleError(values.role),
    network: validateNetwork(values.network),
    authorizer: validateInboundAuth(values.authorizer),
    serverPort: serverPortError(values.serverPort),
    serverPath: serverPathError(values.serverPath),
    allowedPorts: values.hasRemoteAccess ? allowedPortsError(values.allowedPorts) : null,
    ...variableErrors(values.environmentVariables),
    ...sessionTimeErrors(values),
  };
}

/** Whether there is a message in the errors of the form, or of a part of it. */
export function hasErrors(errors: object | string | null | undefined): boolean {
  if (typeof errors !== 'object' || errors === null) return Boolean(errors);
  return Object.values(errors).some((error: object | string | null) => hasErrors(error));
}

function toVariables(
  drafts: readonly EnvironmentVariableDraft[],
  storedKeys: readonly string[] = [],
): Record<string, string> {
  const keys = variableKeys(drafts, storedKeys);
  return Object.fromEntries(drafts.map(({ value }, index) => [keys[index], value]));
}

function toSettings(
  values: AgentFormValues,
): Omit<
  AgentRuntimeConfigurationInput,
  'roleArn' | 'environmentVariables' | 'serverPort' | 'serverPath'
> {
  return {
    description: values.description,
    source: toAgentSource(values.source),
    network: toNetwork(values.network),
    platformVersion: values.platformVersion,
    serverProtocol: values.serverProtocol,
    allowedPorts: values.hasRemoteAccess ? toPortRanges(values.allowedPorts) : [],
    fileSystems: values.fileSystems,
    authorizer: toAuthorizerInput(values.authorizer),
    idleSessionTimeoutSeconds: toSeconds(values.idleSessionTimeout),
    maxLifetimeSeconds: toSeconds(values.maxLifetime),
  };
}

/** Empty for microVMs, also when a provider was chosen before. */
function chosenProvider(values: AgentFormValues): string {
  return runsOnInstances(values) ? values.capacityProviderArn : '';
}

export function toConfigurationInput(
  entered: AgentFormValues,
): Omit<WithRole<CreateAgentRuntimeInput>, 'name'> {
  const values = shownValues(entered);
  const capacityProviderArn = chosenProvider(values);
  return {
    ...toSettings(values),
    ...toServerAddress(values, values.serverProtocol),
    ...(capacityProviderArn ? { capacityProviderArn } : {}),
    role: values.role,
    environmentVariables: toVariables(values.environmentVariables),
  };
}

function variableChanges(
  opened: Readonly<Record<string, string>>,
  edited: Readonly<Record<string, string>>,
): EnvironmentVariableChanges | null {
  const set = Object.fromEntries(
    Object.entries(edited).filter(([key, value]) => opened[key] !== value),
  );
  const remove = Object.keys(opened).filter((key) => !(key in edited));
  return Object.keys(set).length > 0 || remove.length > 0 ? { set, remove } : null;
}

/**
 * A stored port can be the default of its protocol. It has to go when the protocol changes, as the
 * form then shows the default of the new one.
 */
function addressChanges(
  opened: AgentRuntime,
  openedValues: AgentFormValues,
  values: AgentFormValues,
) {
  const fields = ['serverProtocol', 'serverPort', 'serverPath'] as const;
  if (fields.every((field) => values[field] === openedValues[field])) return {};
  const { serverPort, serverPath } = opened;
  return changedFields({ serverPort, serverPath }, toServerAddress(values, values.serverProtocol));
}

/** What the user changed since the update form was opened with a version. */
export interface AgentChanges extends Omit<UpdateAgentRuntimeInput, 'roleArn' | 'loaded'> {
  role?: ServiceRoleChoice;
}

export function agentChanges(opened: AgentRuntime, entered: AgentFormValues): AgentChanges {
  const openedValues = agentValuesFrom(opened);
  // An agent that is on instances already keeps the port and the network that it has
  const values = runsOnInstances(openedValues) ? entered : shownValues(entered);
  const { role } = changedFields({ role: openedValues.role }, { role: values.role });
  const provider = chosenProvider(values);
  const hasOtherProvider = provider !== chosenProvider(openedValues);
  const environmentVariables = variableChanges(
    opened.environmentVariables,
    toVariables(values.environmentVariables, Object.keys(opened.environmentVariables)),
  );
  return {
    ...changedFields(toSettings(openedValues), toSettings(values)),
    ...addressChanges(opened, openedValues, values),
    ...(role ? { role } : {}),
    ...(hasOtherProvider ? { capacityProviderArn: provider || null } : {}),
    ...(environmentVariables ? { environmentVariables } : {}),
  };
}

/**
 * A value that was stored when the form was `firstOpened`, or is now (`opened`), blocks nothing.
 */
export function validateAgentChanges(
  values: AgentFormValues,
  firstOpened: AgentFormValues,
  opened: AgentRuntime,
): AgentFormErrors {
  const hasEdited = editsOf(values, storedStates(firstOpened, agentValuesFrom(opened)));
  const errors = validateAgentForm(values);
  const hasNewTimes = hasEdited('idleSessionTimeout', 'maxLifetime');
  return {
    name: null,
    description: hasEdited('description') ? errors.description : null,
    capacityProviderArn: hasEdited('computeType', 'capacityProviderArn')
      ? errors.capacityProviderArn
      : null,
    source: hasEdited('source') ? errors.source : NO_SOURCE_ERRORS,
    role: hasEdited('role') ? errors.role : null,
    network: hasEdited('network') ? errors.network : NO_VPC_ERRORS,
    authorizer: hasEdited('authorizer') ? errors.authorizer : NO_INBOUND_AUTH_ERRORS,
    serverPort: hasEdited('serverPort') ? errors.serverPort : null,
    serverPath: hasEdited('serverPath') ? errors.serverPath : null,
    allowedPorts: hasEdited('hasRemoteAccess', 'allowedPorts') ? errors.allowedPorts : null,
    // An empty or repeated key would be lost in the changes
    ...variableErrors(values.environmentVariables, Object.keys(opened.environmentVariables)),
    idleSessionTimeout: hasNewTimes ? errors.idleSessionTimeout : null,
    maxLifetime: hasNewTimes ? errors.maxLifetime : null,
  };
}

/** The changes with the units as the form was opened with them. */
export function toAgentSettings(
  opened: AgentRuntime,
  settings: Omit<AgentChanges, 'role'>,
): Omit<UpdateAgentRuntimeInput, 'roleArn'> {
  const { containerUri, code, networkMode, vpc, jwt, capacityProviderArn } = opened;
  const { idleSessionTimeoutSeconds, maxLifetimeSeconds, allowedPorts, fileSystems } = opened;
  const hasNewTimes =
    settings.idleSessionTimeoutSeconds !== undefined || settings.maxLifetimeSeconds !== undefined;
  const loaded = {
    ...(settings.source ? { source: { containerUri, code } } : {}),
    ...(settings.network ? { network: { networkMode, vpc } } : {}),
    ...(settings.authorizer ? { jwt } : {}),
    ...(settings.allowedPorts ? { allowedPorts } : {}),
    ...(settings.fileSystems ? { fileSystems } : {}),
    ...(hasNewTimes ? { sessionTimes: { idleSessionTimeoutSeconds, maxLifetimeSeconds } } : {}),
    ...(settings.capacityProviderArn === undefined ? {} : { capacityProviderArn }),
  };
  return { ...settings, ...(Object.keys(loaded).length > 0 ? { loaded } : {}) };
}

/**
 * The values of a form whose agent was changed elsewhere, with what the user changed. The source,
 * the network and the authorizer are one value each, so they stay in one piece.
 */
export function reapplyAgentEdits(
  opened: AgentFormValues,
  current: AgentFormValues,
  reopened: AgentFormValues,
): AgentFormValues {
  return {
    ...reapplyFields(opened, current, reopened, [
      ['idleSessionTimeout', 'maxLifetime'],
      ['computeType', 'capacityProviderArn'],
      ['hasRemoteAccess', 'allowedPorts'],
    ]),
    environmentVariables: reapplyEntries(
      opened.environmentVariables,
      current.environmentVariables,
      reopened.environmentVariables,
      ({ key }) => key,
    ),
  };
}

function describeDuration({ amount, unit }: DurationValue): string {
  return amount ? `${amount} ${unit}` : '';
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeAgent(values: AgentFormValues): FieldTexts {
  const capacityProviderArn = chosenProvider(values);
  return {
    Description: values.description,
    'Runtime platform version': values.platformVersion,
    ...describeAgentSource(values.source),
    'Service role': describeServiceRole(values.role),
    ...describeNetwork(values.network),
    Protocol: formatServerProtocol(values.serverProtocol),
    Port: values.serverPort,
    Path: `/${values.serverPath}`,
    'Allowed ports': values.hasRemoteAccess ? describePorts(values.allowedPorts) : '',
    ...describeFileSystems(values.fileSystems),
    ...describeInboundAuth(values.authorizer),
    'Session idle timeout': describeDuration(values.idleSessionTimeout),
    'Runtime lifecycle': describeDuration(values.maxLifetime),
    'Capacity provider': capacityProviderArn ? capacityProviderId(capacityProviderArn) : '',
    ...Object.fromEntries(
      values.environmentVariables.map(({ key, value }) => [`Environment variable ${key}`, value]),
    ),
  };
}
