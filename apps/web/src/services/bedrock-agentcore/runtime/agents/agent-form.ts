import { changedFields } from '../../../../utils/changed-fields';
import { capacityProviderId } from '../../capacity-providers/capacity-format';
import {
  type AuthorizerInput,
  authorizerText,
  JWT_FIELDS,
  JWT_TEXTS,
  type JwtFormErrors,
  type JwtFormValues,
  jwtFormValues,
  NO_JWT_ERRORS,
  toJwtAuthorizerInput,
  validateJwt,
} from '../../components/jwt-authorizer';
import { another, named, type Rebased, rebaseForm } from '../../components/rebase-form';
import {
  type ServiceRoleChoice,
  serviceRoleError,
  storedRoleText,
} from '../../components/service-role';
import {
  NO_VPC_ERRORS,
  validateVpc,
  type VpcErrors,
  type VpcValues,
  vpcValues,
} from '../../components/vpc-values';
import { formatNetworkMode, formatServerProtocol } from '../runtime-format';
import type {
  AgentNetworkInput,
  AgentRuntime,
  AgentRuntimeConfigurationInput,
  CreateAgentRuntimeInput,
  EnvironmentVariableChanges,
  NetworkMode,
  ServerProtocol,
  UpdateAgentRuntimeInput,
} from '../runtime-types';
import {
  type AgentSourceErrors,
  type AgentSourceValues,
  agentSourceValues,
  NO_SOURCE_ERRORS,
  rebaseAgentSource,
  toAgentSource,
  validateAgentSource,
} from './agent-source';

export const MAX_DESCRIPTION_LENGTH = 1200;
export const MAX_ENDPOINT_DESCRIPTION_LENGTH = 256;
export const MAX_ENVIRONMENT_VARIABLES = 50;
const MAX_VARIABLE_KEY_LENGTH = 100;
const MAX_VARIABLE_VALUE_LENGTH = 5000;
const MIN_LIFECYCLE_SECONDS = 60;
/** The service's own defaults, which the form shows: 15 minutes and 8 hours. */
const DEFAULT_IDLE_TIMEOUT_SECONDS = 900;
const DEFAULT_MAX_LIFETIME_SECONDS = 28_800;

// AgentCore's rule for agent and endpoint names
const NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/;
const WHOLE_NUMBER_PATTERN = /^\d+$/;

export const NAME_CONSTRAINT =
  'Up to 48 characters. Start with a letter and use letters, numbers and underscores (_).';
export const ROLE_NAME_PREFIX = 'AmazonBedrockAgentCoreRuntimeRole';

export interface EnvironmentVariableDraft {
  key: string;
  value: string;
}

export interface AgentNetworkValues extends VpcValues {
  mode: NetworkMode;
}

export interface AgentAuthorizerValues extends JwtFormValues {
  type: AuthorizerInput['type'];
}

export interface AgentFormValues {
  name: string;
  description: string;
  source: AgentSourceValues;
  role: ServiceRoleChoice;
  network: AgentNetworkValues;
  serverProtocol: ServerProtocol;
  authorizer: AgentAuthorizerValues;
  environmentVariables: EnvironmentVariableDraft[];
  /** In seconds. */
  idleSessionTimeout: string;
  maxLifetime: string;
  /** Empty when the agent has none. */
  capacityProviderArn: string;
}

export interface AgentFormErrors {
  name: string | null;
  description: string | null;
  source: AgentSourceErrors;
  role: string | null;
  network: VpcErrors;
  authorizer: JwtFormErrors;
  /** One entry per row: the error under its key, or null. */
  variableKeys: (string | null)[];
  variableValues: (string | null)[];
  idleSessionTimeout: string | null;
  maxLifetime: string | null;
}

export function initialAgentValues(defaultRoleName: string): AgentFormValues {
  return {
    name: '',
    description: '',
    source: agentSourceValues(null),
    role: { mode: 'new', roleName: defaultRoleName },
    network: { mode: 'PUBLIC', ...vpcValues(null) },
    serverProtocol: 'HTTP',
    authorizer: { type: 'AWS_IAM', ...jwtFormValues(null) },
    environmentVariables: [],
    idleSessionTimeout: String(DEFAULT_IDLE_TIMEOUT_SECONDS),
    maxLifetime: String(DEFAULT_MAX_LIFETIME_SECONDS),
    capacityProviderArn: '',
  };
}

function toVariableDrafts(variables: Readonly<Record<string, string>>): EnvironmentVariableDraft[] {
  return Object.entries(variables).map(([key, value]) => ({ key, value }));
}

/** The update form starts from the latest version, with its role chosen. */
export function agentValuesFrom(runtime: AgentRuntime): AgentFormValues {
  const protocol = runtime.serverProtocol as ServerProtocol | null;
  return {
    name: runtime.name,
    description: runtime.description ?? '',
    source: agentSourceValues(runtime),
    role: { mode: 'existing', roleArn: runtime.roleArn },
    network: {
      mode: runtime.networkMode === 'VPC' ? 'VPC' : 'PUBLIC',
      ...vpcValues(runtime.vpc),
    },
    serverProtocol: protocol ?? 'HTTP',
    authorizer: { type: runtime.jwt ? 'CUSTOM_JWT' : 'AWS_IAM', ...jwtFormValues(runtime.jwt) },
    environmentVariables: toVariableDrafts(runtime.environmentVariables),
    idleSessionTimeout: String(runtime.idleSessionTimeoutSeconds ?? ''),
    maxLifetime: String(runtime.maxLifetimeSeconds ?? ''),
    capacityProviderArn: runtime.capacityProviderArn ?? '',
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
    ? 'The description can have up to 1,200 characters.'
    : null;
}

function variableKeyErrors(variables: readonly EnvironmentVariableDraft[]): (string | null)[] {
  return variables.map((variable, index) => {
    const key = variable.key.trim();
    if (!key) return 'Enter a key.';
    if (key.length > MAX_VARIABLE_KEY_LENGTH) return 'Use up to 100 characters.';
    const isRepeated = variables.some(
      (other, otherIndex) => otherIndex < index && other.key.trim() === key,
    );
    return isRepeated ? 'Keys must be unique.' : null;
  });
}

function variableErrors(
  variables: readonly EnvironmentVariableDraft[],
): Pick<AgentFormErrors, 'variableKeys' | 'variableValues'> {
  return {
    variableKeys: variableKeyErrors(variables),
    variableValues: variables.map((variable) =>
      variable.value.length > MAX_VARIABLE_VALUE_LENGTH ? 'Use up to 5,000 characters.' : null,
    ),
  };
}

function secondsError(text: string): string | null {
  const isValid = WHOLE_NUMBER_PATTERN.test(text) && Number(text) >= MIN_LIFECYCLE_SECONDS;
  return isValid ? null : 'Enter a whole number of 60 or more.';
}

export function validateAgentForm(values: AgentFormValues): AgentFormErrors {
  return {
    name: nameError(values.name, 'Enter an agent name.'),
    description: descriptionError(values.description),
    source: validateAgentSource(values.source),
    role: serviceRoleError(values.role),
    network: values.network.mode === 'VPC' ? validateVpc(values.network) : NO_VPC_ERRORS,
    authorizer:
      values.authorizer.type === 'CUSTOM_JWT' ? validateJwt(values.authorizer) : NO_JWT_ERRORS,
    ...variableErrors(values.environmentVariables),
    idleSessionTimeout: secondsError(values.idleSessionTimeout),
    maxLifetime: secondsError(values.maxLifetime),
  };
}

export function hasAgentFormErrors(errors: AgentFormErrors): boolean {
  return Object.values(errors).some((error) =>
    typeof error === 'object' && error !== null ? Object.values(error).some(Boolean) : error,
  );
}

function toVariables(drafts: readonly EnvironmentVariableDraft[]): Record<string, string> {
  return Object.fromEntries(drafts.map((variable) => [variable.key.trim(), variable.value]));
}

function toNetwork({ mode, subnetIds, securityGroupIds }: AgentNetworkValues): AgentNetworkInput {
  return mode === 'VPC' ? { mode, subnetIds, securityGroupIds } : { mode };
}

function toAuthorizer(values: AgentAuthorizerValues): AuthorizerInput {
  return values.type === 'CUSTOM_JWT'
    ? { type: 'CUSTOM_JWT', ...toJwtAuthorizerInput(values) }
    : { type: 'AWS_IAM' };
}

/** `stored` is the version that the update form changes. */
function toSettings(
  values: AgentFormValues,
  stored?: AgentRuntime,
): Omit<AgentRuntimeConfigurationInput, 'roleArn' | 'environmentVariables'> {
  return {
    description: values.description,
    source: toAgentSource(values.source, stored?.code?.entryPoint),
    network: toNetwork(values.network),
    serverProtocol: values.serverProtocol,
    authorizer: toAuthorizer(values.authorizer),
    idleSessionTimeoutSeconds: Number(values.idleSessionTimeout),
    maxLifetimeSeconds: Number(values.maxLifetime),
  };
}

export function toConfigurationInput(
  values: AgentFormValues,
  roleArn: string,
): Omit<CreateAgentRuntimeInput, 'name' | 'tags'> {
  const { capacityProviderArn } = values;
  return {
    ...toSettings(values),
    ...(capacityProviderArn ? { capacityProviderArn } : {}),
    roleArn,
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

/** What the user changed since the update form was opened with a version. */
export interface AgentChanges extends Omit<UpdateAgentRuntimeInput, 'roleArn' | 'loaded'> {
  role?: ServiceRoleChoice;
}

export function agentChanges(opened: AgentRuntime, values: AgentFormValues): AgentChanges {
  const openedValues = agentValuesFrom(opened);
  const { role } = changedFields({ role: openedValues.role }, { role: values.role });
  const hasOtherProvider = values.capacityProviderArn !== openedValues.capacityProviderArn;
  const environmentVariables = variableChanges(
    opened.environmentVariables,
    toVariables(values.environmentVariables),
  );
  return {
    ...changedFields(toSettings(openedValues, opened), toSettings(values, opened)),
    ...(role ? { role } : {}),
    ...(hasOtherProvider ? { capacityProviderArn: values.capacityProviderArn || null } : {}),
    ...(environmentVariables ? { environmentVariables } : {}),
  };
}

/** Checks only what the user changed: a stored setting that stays as it is goes nowhere. */
export function validateAgentChanges(
  opened: AgentRuntime,
  values: AgentFormValues,
): AgentFormErrors {
  const changes = agentChanges(opened, values);
  const { idleSessionTimeoutSeconds, maxLifetimeSeconds } = changes;
  return {
    name: null,
    description: descriptionError(changes.description ?? ''),
    source: changes.source
      ? validateAgentSource(values.source, opened.code?.entryPoint)
      : NO_SOURCE_ERRORS,
    role: changes.role ? serviceRoleError(changes.role) : null,
    network: changes.network?.mode === 'VPC' ? validateVpc(values.network) : NO_VPC_ERRORS,
    authorizer:
      changes.authorizer?.type === 'CUSTOM_JWT'
        ? validateJwt(values.authorizer, opened.jwt?.customClaims)
        : NO_JWT_ERRORS,
    // An empty or repeated key would be lost in the changes
    ...variableErrors(values.environmentVariables),
    idleSessionTimeout:
      idleSessionTimeoutSeconds === undefined ? null : secondsError(values.idleSessionTimeout),
    maxLifetime: maxLifetimeSeconds === undefined ? null : secondsError(values.maxLifetime),
  };
}

/** `roleArn` is the role of `changes.role`, which can be a new one. */
export function toUpdateInput(
  opened: AgentRuntime,
  { role, ...settings }: AgentChanges,
  roleArn: string | undefined,
): UpdateAgentRuntimeInput {
  const { containerUri, code, networkMode, vpc, jwt, capacityProviderArn } = opened;
  const { idleSessionTimeoutSeconds, maxLifetimeSeconds } = opened;
  const hasNewTimes =
    settings.idleSessionTimeoutSeconds !== undefined || settings.maxLifetimeSeconds !== undefined;
  // Only the names: the value of a variable can be a secret
  const variableNames = Object.keys(settings.environmentVariables?.set ?? {}).filter((key) =>
    Object.hasOwn(opened.environmentVariables, key),
  );
  const loaded = {
    ...(settings.source ? { source: { containerUri, code } } : {}),
    ...(settings.network ? { network: { networkMode, vpc } } : {}),
    ...(settings.authorizer ? { jwt } : {}),
    ...(hasNewTimes ? { sessionTimes: { idleSessionTimeoutSeconds, maxLifetimeSeconds } } : {}),
    ...(settings.capacityProviderArn === undefined ? {} : { capacityProviderArn }),
    ...(variableNames.length > 0 ? { variableNames } : {}),
  };
  return {
    ...settings,
    ...(role ? { roleArn } : {}),
    ...(Object.keys(loaded).length > 0 ? { loaded } : {}),
  };
}

function networkText({ mode, subnetIds, securityGroupIds }: AgentNetworkValues): string {
  const text = `Network mode ${formatNetworkMode(mode)}`;
  return mode === 'VPC'
    ? `${text} with ${named('Subnets')(subnetIds)} and ${named('Security groups')(securityGroupIds)}`
    : text;
}

/** Each variable stands for itself. The texts leave the values out, as one can be a secret. */
function rebaseVariables(
  opened: Readonly<Record<string, string>>,
  edited: Readonly<Record<string, string>>,
  stored: Readonly<Record<string, string>>,
): Rebased<Record<string, string>> {
  const { set, remove } = variableChanges(opened, edited) ?? { set: {}, remove: [] };
  const kept = Object.entries(stored).filter(([key]) => !remove.includes(key));
  const values = { ...Object.fromEntries(kept), ...set };
  const replaced = [...Object.keys(set), ...remove]
    .filter((key) => stored[key] !== opened[key] && stored[key] !== values[key])
    .map((key) =>
      Object.hasOwn(stored, key)
        ? `another value of the environment variable ${key}`
        : `no environment variable ${key}`,
    );
  return { values, replaced };
}

/**
 * The user's changes on top of a version that was saved elsewhere while the form was open, so the
 * next save puts back nothing that the user did not enter.
 */
export function rebaseAgentValues(
  opened: AgentRuntime,
  values: AgentFormValues,
  stored: AgentRuntime,
): Rebased<AgentFormValues> {
  const openedValues = agentValuesFrom(opened);
  const storedValues = agentValuesFrom(stored);
  const settings = rebaseForm(openedValues, values, storedValues, {
    description: another('description'),
    role: storedRoleText,
    // Security groups belong to the VPC of the subnets, so the network stays in one piece
    network: networkText,
    serverProtocol: (protocol) => `Server protocol ${formatServerProtocol(protocol)}`,
    idleSessionTimeout: named('Idle session timeout'),
    maxLifetime: named('Maximum lifetime'),
    capacityProviderArn: (arn) =>
      arn ? `Capacity provider ${capacityProviderId(arn)}` : 'no capacity provider',
  });
  const source = rebaseAgentSource(openedValues.source, values.source, storedValues.source);
  const authorizer = rebaseForm(
    openedValues.authorizer,
    values.authorizer,
    storedValues.authorizer,
    { type: authorizerText, ...JWT_TEXTS },
    [{ kind: 'type', fields: JWT_FIELDS }],
  );
  const variables = rebaseVariables(
    opened.environmentVariables,
    toVariables(values.environmentVariables),
    stored.environmentVariables,
  );
  return {
    values: {
      ...settings.values,
      source: source.values,
      authorizer: authorizer.values,
      environmentVariables: toVariableDrafts(variables.values),
    },
    replaced: [settings, source, authorizer, variables].flatMap(({ replaced }) => replaced),
  };
}
