import { serviceRoleError, type ServiceRoleChoice } from '../../components/service-role';
import type {
  AgentRuntime,
  AgentRuntimeConfigurationInput,
  NetworkMode,
  ServerProtocol,
} from '../runtime-types';

export const MAX_DESCRIPTION_LENGTH = 1200;
export const MAX_ENDPOINT_DESCRIPTION_LENGTH = 256;
export const MAX_ENVIRONMENT_VARIABLES = 50;
const MAX_VARIABLE_KEY_LENGTH = 100;
const MAX_VARIABLE_VALUE_LENGTH = 5000;

// AgentCore's rules for agent and endpoint names and for the ECR image URI
const NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/;
const CONTAINER_URI_PATTERN =
  /^(([0-9]{12})\.dkr\.ecr\.([a-z0-9-]+)\.amazonaws\.com(\.cn)?|public\.ecr\.aws)\/((?:[a-z0-9]+(?:[._-][a-z0-9]+)*\/)*[a-z0-9]+(?:[._-][a-z0-9]+)*)(?::([^:@]{1,300}))?(?:@(.+))?$/;

export const NAME_CONSTRAINT =
  'Up to 48 characters. Start with a letter and use letters, numbers and underscores (_).';
export const CONTAINER_URI_CONSTRAINT =
  'Format: <account id>.dkr.ecr.<region>.amazonaws.com/<repository>:<tag>';
export const ROLE_NAME_PREFIX = 'AmazonBedrockAgentCoreRuntimeRole';

export interface EnvironmentVariableDraft {
  key: string;
  value: string;
}

export interface AgentFormValues {
  name: string;
  description: string;
  containerUri: string;
  role: ServiceRoleChoice;
  networkMode: NetworkMode;
  serverProtocol: ServerProtocol;
  environmentVariables: EnvironmentVariableDraft[];
}

export interface AgentFormErrors {
  name: string | null;
  description: string | null;
  containerUri: string | null;
  role: string | null;
  /** One entry per row: the error under its key, or null. */
  variableKeys: (string | null)[];
  variableValues: (string | null)[];
}

export function initialAgentValues(defaultRoleName: string): AgentFormValues {
  return {
    name: '',
    description: '',
    containerUri: '',
    role: { mode: 'new', roleName: defaultRoleName },
    networkMode: 'PUBLIC',
    serverProtocol: 'HTTP',
    environmentVariables: [],
  };
}

/** The update form starts from the latest version, with its role chosen. */
export function agentValuesFrom(runtime: AgentRuntime): AgentFormValues {
  const protocol = runtime.serverProtocol as ServerProtocol | null;
  return {
    name: runtime.name,
    description: runtime.description ?? '',
    containerUri: runtime.containerUri ?? '',
    role: { mode: 'existing', roleArn: runtime.roleArn },
    networkMode: 'PUBLIC',
    serverProtocol: protocol ?? 'HTTP',
    environmentVariables: Object.entries(runtime.environmentVariables).map(([key, value]) => ({
      key,
      value,
    })),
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

function containerUriError(uri: string): string | null {
  const trimmed = uri.trim();
  if (!trimmed) return 'Enter a container image URI.';
  if (!CONTAINER_URI_PATTERN.test(trimmed)) {
    return 'Enter an Amazon ECR image URI such as <account id>.dkr.ecr.<region>.amazonaws.com/<repository>:<tag>.';
  }
  return null;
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

/** `includeName` is false on the update form, where the name cannot change. */
export function validateAgentForm(values: AgentFormValues, includeName: boolean): AgentFormErrors {
  return {
    name: includeName ? nameError(values.name, 'Enter an agent name.') : null,
    description:
      values.description.length > MAX_DESCRIPTION_LENGTH
        ? 'The description can have up to 1,200 characters.'
        : null,
    containerUri: containerUriError(values.containerUri),
    role: serviceRoleError(values.role),
    variableKeys: variableKeyErrors(values.environmentVariables),
    variableValues: values.environmentVariables.map((variable) =>
      variable.value.length > MAX_VARIABLE_VALUE_LENGTH ? 'Use up to 5,000 characters.' : null,
    ),
  };
}

export function hasAgentFormErrors(errors: AgentFormErrors): boolean {
  return (
    Boolean(errors.name || errors.description || errors.containerUri || errors.role) ||
    errors.variableKeys.some(Boolean) ||
    errors.variableValues.some(Boolean)
  );
}

export function toConfigurationInput(
  values: AgentFormValues,
  roleArn: string,
): AgentRuntimeConfigurationInput {
  return {
    description: values.description,
    containerUri: values.containerUri.trim(),
    roleArn,
    networkMode: values.networkMode,
    serverProtocol: values.serverProtocol,
    environmentVariables: Object.fromEntries(
      values.environmentVariables.map((variable) => [variable.key.trim(), variable.value]),
    ),
  };
}
