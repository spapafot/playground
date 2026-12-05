import { formatCommand, parseCommand, PUBLIC_ENDPOINT_PROTOCOLS } from './containers-format';
import type {
  ContainerDeployment,
  ContainerInput,
  ContainerProtocol,
  DeploymentInput,
  HealthCheckInput,
} from './containers-types';

/** The emulator's (and AWS's) defaults when a deployment gives no health check. */
export const DEFAULT_HEALTH_CHECK_PATH = '/';
export const DEFAULT_SUCCESS_CODES = '200-499';

const MAX_CONTAINER_NAME_LENGTH = 53;
const MAX_IMAGE_LENGTH = 256;
const MAX_PORT = 65_535;
const MIN_SUCCESS_CODE = 200;
const MAX_SUCCESS_CODE = 499;
// The same rules as the API's containers-schemas.ts
const DNS_LABEL_PATTERN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
const ENVIRONMENT_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;
const PORT_PATTERN = /^\d{1,5}$/;
const SUCCESS_CODES_PATTERN = /^\d{3}(-\d{3})?(,\d{3}(-\d{3})?)*$/;

export const DNS_LABEL_ERROR =
  'Use lower-case letters, numbers and hyphens; start and end with a letter or number.';

export interface EnvironmentDraft {
  key: string;
  value: string;
}

export interface PortDraft {
  port: string;
  protocol: ContainerProtocol;
}

export interface ContainerDraft {
  name: string;
  image: string;
  /** The launch command as typed; parseCommand splits it into parts. */
  command: string;
  environment: EnvironmentDraft[];
  ports: PortDraft[];
}

type HealthCheckTimings = Pick<
  HealthCheckInput,
  'healthyThreshold' | 'unhealthyThreshold' | 'timeoutSeconds' | 'intervalSeconds'
>;

export interface DeploymentDraft {
  containers: ContainerDraft[];
  /** The container that serves the public endpoint, by its position; null for none. */
  endpointIndex: number | null;
  endpointPort: string;
  healthCheckPath: string;
  successCodes: string;
  /** The form edits only the path and codes; the other health check settings are kept. */
  healthCheckTimings: HealthCheckTimings;
}

export interface ContainerErrors {
  name?: string;
  image?: string;
  command?: string;
  /** By row. */
  environmentKeys: Record<number, string>;
  ports: Record<number, string>;
}

export interface DeploymentErrors {
  containers: ContainerErrors[];
  endpointPort?: string;
  healthCheckPath?: string;
  successCodes?: string;
}

export function emptyContainerDraft(): ContainerDraft {
  return { name: '', image: '', command: '', environment: [], ports: [] };
}

export function newDeploymentDraft(): DeploymentDraft {
  return {
    containers: [emptyContainerDraft()],
    endpointIndex: null,
    endpointPort: '',
    healthCheckPath: DEFAULT_HEALTH_CHECK_PATH,
    successCodes: DEFAULT_SUCCESS_CODES,
    healthCheckTimings: {},
  };
}

function definedTimings(deployment: ContainerDeployment): HealthCheckTimings {
  const healthCheck = deployment.publicEndpoint?.healthCheck;
  if (!healthCheck) return {};
  const timings: HealthCheckTimings = {};
  if (healthCheck.healthyThreshold !== null) {
    timings.healthyThreshold = healthCheck.healthyThreshold;
  }
  if (healthCheck.unhealthyThreshold !== null) {
    timings.unhealthyThreshold = healthCheck.unhealthyThreshold;
  }
  if (healthCheck.timeoutSeconds !== null) timings.timeoutSeconds = healthCheck.timeoutSeconds;
  if (healthCheck.intervalSeconds !== null) timings.intervalSeconds = healthCheck.intervalSeconds;
  return timings;
}

/** "Modify your deployment" starts from the current deployment; without one, from scratch. */
export function deploymentDraftFrom(deployment: ContainerDeployment | null): DeploymentDraft {
  if (!deployment || deployment.containers.length === 0) return newDeploymentDraft();
  const endpoint = deployment.publicEndpoint;
  const endpointIndex = endpoint
    ? deployment.containers.findIndex(
        (container) => container.containerName === endpoint.containerName,
      )
    : -1;
  return {
    containers: deployment.containers.map((container) => ({
      name: container.containerName,
      image: container.image,
      command: formatCommand(container.command),
      environment: container.environment.map(({ key, value }) => ({ key, value })),
      ports: container.ports.map(({ port, protocol }) => ({
        port: String(port),
        protocol: protocol as ContainerProtocol,
      })),
    })),
    endpointIndex: endpointIndex >= 0 ? endpointIndex : null,
    endpointPort: endpoint && endpointIndex >= 0 ? String(endpoint.containerPort) : '',
    healthCheckPath: endpoint?.healthCheck?.path ?? DEFAULT_HEALTH_CHECK_PATH,
    successCodes: endpoint?.healthCheck?.successCodes ?? DEFAULT_SUCCESS_CODES,
    healthCheckTimings: definedTimings(deployment),
  };
}

/** Removes a container entry and keeps the public endpoint on the same container. */
export function removeContainer(draft: DeploymentDraft, index: number): DeploymentDraft {
  let endpointIndex = draft.endpointIndex;
  if (endpointIndex === index) endpointIndex = null;
  else if (endpointIndex !== null && endpointIndex > index) endpointIndex -= 1;
  return {
    ...draft,
    containers: draft.containers.filter((_container, containerIndex) => containerIndex !== index),
    endpointIndex,
    endpointPort: endpointIndex === null ? '' : draft.endpointPort,
  };
}

/** The ports of a container that can serve the public endpoint: open HTTP and HTTPS ports. */
export function endpointPortOptions(container: ContainerDraft | undefined): string[] {
  return (container?.ports ?? [])
    .filter((port) => PUBLIC_ENDPOINT_PROTOCOLS.has(port.protocol) && isValidPort(port.port.trim()))
    .map((port) => port.port.trim());
}

function isValidPort(port: string): boolean {
  return PORT_PATTERN.test(port) && Number(port) >= 1 && Number(port) <= MAX_PORT;
}

function containerNameError(name: string, isRepeated: boolean): string | undefined {
  if (!name) return 'Enter a container name.';
  if (name.length > MAX_CONTAINER_NAME_LENGTH) {
    return `Use 1 to ${MAX_CONTAINER_NAME_LENGTH} characters.`;
  }
  if (!DNS_LABEL_PATTERN.test(name)) return DNS_LABEL_ERROR;
  if (isRepeated) return 'Each container needs a different name.';
  return undefined;
}

function imageError(image: string): string | undefined {
  if (!image) return 'Enter an image, for example nginx:latest.';
  if (image.length > MAX_IMAGE_LENGTH) return `Use at most ${MAX_IMAGE_LENGTH} characters.`;
  return undefined;
}

function environmentKeyErrors(environment: readonly EnvironmentDraft[]): Record<number, string> {
  const errors: Record<number, string> = {};
  const seen = new Set<string>();
  environment.forEach(({ key }, index) => {
    const trimmed = key.trim();
    if (!trimmed) errors[index] = 'Enter a key.';
    else if (!ENVIRONMENT_KEY_PATTERN.test(trimmed)) {
      errors[index] = 'Use letters, numbers and underscores, not starting with a number.';
    } else if (seen.has(trimmed)) errors[index] = 'Each key can be used once.';
    seen.add(trimmed);
  });
  return errors;
}

function portErrors(ports: readonly PortDraft[]): Record<number, string> {
  const errors: Record<number, string> = {};
  const seen = new Set<number>();
  ports.forEach(({ port }, index) => {
    const trimmed = port.trim();
    if (!isValidPort(trimmed)) errors[index] = 'Enter a port from 1 to 65535.';
    else if (seen.has(Number(trimmed))) errors[index] = 'Each port can be opened once.';
    seen.add(Number(trimmed));
  });
  return errors;
}

function successCodesError(successCodes: string): string | undefined {
  const inRange = successCodes
    .split(/[,-]/)
    .map(Number)
    .every((code) => code >= MIN_SUCCESS_CODE && code <= MAX_SUCCESS_CODE);
  return SUCCESS_CODES_PATTERN.test(successCodes) && inRange
    ? undefined
    : 'Use HTTP codes from 200 to 499, for example 200-299 or 200,202.';
}

function hasContainerErrors(errors: ContainerErrors): boolean {
  const fieldErrors = [errors.name, errors.image, errors.command];
  return (
    fieldErrors.some((error) => error !== undefined) ||
    Object.keys(errors.environmentKeys).length > 0 ||
    Object.keys(errors.ports).length > 0
  );
}

/** The errors to show under each field, or null when the deployment can be sent. */
export function validateDeploymentDraft(draft: DeploymentDraft): DeploymentErrors | null {
  const names = draft.containers.map((container) => container.name.trim());
  const containers = draft.containers.map((container, index) => {
    const name = names[index] ?? '';
    return {
      name: containerNameError(name, names.indexOf(name) !== index),
      image: imageError(container.image.trim()),
      command:
        parseCommand(container.command) === null
          ? 'Close the quote in the launch command.'
          : undefined,
      environmentKeys: environmentKeyErrors(container.environment),
      ports: portErrors(container.ports),
    } satisfies ContainerErrors;
  });
  const errors: DeploymentErrors = { containers };
  if (draft.endpointIndex !== null) {
    const container = draft.containers[draft.endpointIndex];
    const portOptions = endpointPortOptions(container);
    if (portOptions.length === 0) {
      errors.endpointPort =
        'Open an HTTP or HTTPS port on this container to make it the public endpoint.';
    } else if (!portOptions.includes(draft.endpointPort)) {
      errors.endpointPort = 'Choose the port that serves the public endpoint.';
    }
    if (!draft.healthCheckPath.trim().startsWith('/')) {
      errors.healthCheckPath = 'Start the path with /.';
    }
    errors.successCodes = successCodesError(draft.successCodes.trim());
  }
  const endpointErrors = [errors.endpointPort, errors.healthCheckPath, errors.successCodes];
  const hasErrors =
    containers.some(hasContainerErrors) || endpointErrors.some((error) => error !== undefined);
  return hasErrors ? errors : null;
}

function toContainerInput(container: ContainerDraft): ContainerInput {
  return {
    image: container.image.trim(),
    command: parseCommand(container.command) ?? [],
    environment: Object.fromEntries(
      container.environment.map(({ key, value }) => [key.trim(), value]),
    ),
    ports: Object.fromEntries(container.ports.map(({ port, protocol }) => [port.trim(), protocol])),
  };
}

/** The API's deployment; call it only once validateDeploymentDraft answers null. */
export function toDeploymentInput(draft: DeploymentDraft): DeploymentInput {
  const containers = Object.fromEntries(
    draft.containers.map((container) => [container.name.trim(), toContainerInput(container)]),
  );
  const endpointContainer =
    draft.endpointIndex === null ? undefined : draft.containers[draft.endpointIndex];
  if (!endpointContainer) return { containers };
  return {
    containers,
    publicEndpoint: {
      containerName: endpointContainer.name.trim(),
      containerPort: Number(draft.endpointPort),
      healthCheck: {
        ...draft.healthCheckTimings,
        path: draft.healthCheckPath.trim(),
        successCodes: draft.successCodes.trim(),
      },
    },
  };
}
