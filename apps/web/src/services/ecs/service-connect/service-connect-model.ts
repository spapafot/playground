import type { ServiceConnectSettings, TaskDefinitionContainer } from '../clusters/clusters-types';

/** The Service Connect settings of Create service and Update service. */

/** "client" only calls the services of the namespace; "server" also offers its own ports. */
export type ServiceConnectMode = 'client' | 'server';

export interface EndpointValues {
  portName: string | null;
  discoveryName: string;
  dnsName: string;
  /** Empty for an endpoint without a client alias. */
  port: string;
  /** The port that the service has this endpoint for; null for a row that was added. */
  loadedPortName: string | null;
  /** The loaded endpoint has settings without a field here. They belong to its port. */
  hasOtherSettings: boolean;
}

export interface ServiceConnectValues {
  enabled: boolean;
  mode: ServiceConnectMode;
  namespace: string;
  endpoints: EndpointValues[];
}

/** What the user edited; null follows the cluster and the task definition. */
export type StoredServiceConnect = Omit<ServiceConnectValues, 'namespace' | 'endpoints'> & {
  namespace: string | null;
  endpoints: EndpointValues[] | null;
};

export interface NamedPort {
  name: string;
  containerPort: number;
}

/** Where the defaults come from. */
export interface ServiceConnectSource {
  defaultNamespace: string | null;
  ports: readonly NamedPort[];
}

/** Mirror of the "serviceConnect" body of the service routes. */
export interface ServiceConnectInput {
  namespace: string;
  endpoints: EndpointInput[];
}

interface EndpointInput {
  portName: string;
  discoveryName?: string;
  dnsName?: string;
  port?: number;
  /** An update then does not keep the settings of an earlier endpoint with the same port. */
  isNew?: boolean;
}

export type EndpointErrors = Partial<
  Record<'portName' | 'discoveryName' | 'dnsName' | 'port', string>
>;
export interface ServiceConnectErrors {
  namespace?: string;
  /** About the list as a whole. */
  endpoints?: string;
  rows: EndpointErrors[];
}

export const NO_SERVICE_CONNECT_ERRORS: ServiceConnectErrors = { rows: [] };
export const DEFAULT_SERVICE_CONNECT: StoredServiceConnect = {
  enabled: false,
  mode: 'client',
  namespace: null,
  endpoints: null,
};

const NAMESPACE_PATTERN = /^[!-~]+$/;
const DISCOVERY_NAME_PATTERN = /^[a-z0-9_][a-z0-9_-]{0,63}$/;
const DNS_NAME_PATTERN = /^[a-z0-9_.][a-z0-9_.-]{0,126}$/;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
const MAX_PORT = 65_535;

/** Service Connect names a port by its port mapping's name, so a port without one is no choice. */
export function toNamedPorts(containers: readonly TaskDefinitionContainer[]): NamedPort[] {
  return containers.flatMap((container) =>
    (container.portMappings ?? []).flatMap(({ name, containerPort }) =>
      name && containerPort ? [{ name, containerPort }] : [],
    ),
  );
}

export function toEndpoint(port: NamedPort | undefined): EndpointValues {
  return {
    portName: port?.name ?? null,
    discoveryName: '',
    dnsName: '',
    port: port ? String(port.containerPort) : '',
    loadedPortName: null,
    hasOtherSettings: false,
  };
}

export function resolveServiceConnect(
  stored: StoredServiceConnect,
  source: ServiceConnectSource,
): ServiceConnectValues {
  return {
    ...stored,
    namespace: stored.namespace ?? source.defaultNamespace ?? '',
    endpoints: stored.endpoints ?? source.ports.slice(0, 1).map(toEndpoint),
  };
}

export function fromServiceConnect(settings: ServiceConnectSettings | null): StoredServiceConnect {
  if (!settings) return DEFAULT_SERVICE_CONNECT;
  const isServer = settings.endpoints.length > 0;
  return {
    enabled: true,
    mode: isServer ? 'server' : 'client',
    namespace: settings.namespace,
    endpoints: isServer
      ? settings.endpoints.map((endpoint) => ({
          portName: endpoint.portName,
          discoveryName: endpoint.discoveryName ?? '',
          dnsName: endpoint.dnsName ?? '',
          port: endpoint.port === null ? '' : String(endpoint.port),
          loadedPortName: endpoint.portName,
          hasOtherSettings: endpoint.hasOtherSettings,
        }))
      : null,
  };
}

export function validateNamespace(namespace: string): string | undefined {
  if (!namespace.trim()) return 'Choose or enter a namespace.';
  return NAMESPACE_PATTERN.test(namespace.trim())
    ? undefined
    : 'Use letters, numbers and symbols, without spaces.';
}

/** The name and port the other services call. */
function clientAddress(endpoint: EndpointValues): string {
  const name = endpoint.dnsName || endpoint.discoveryName || endpoint.portName;
  return `${name ?? ''}:${endpoint.port.trim()}`;
}

function validatePort(
  endpoint: EndpointValues,
  earlier: readonly EndpointValues[],
): string | undefined {
  const port = endpoint.port.trim();
  if (!port) return endpoint.dnsName ? 'Enter a port for the DNS name.' : undefined;
  const number = Number(port);
  if (!WHOLE_NUMBER_PATTERN.test(port) || number < 1 || number > MAX_PORT) {
    return `Enter a port from 1 to ${MAX_PORT}.`;
  }
  return earlier.some((other) => clientAddress(other) === clientAddress(endpoint))
    ? 'Another row has this DNS name and port.'
    : undefined;
}

function validateEndpoint(
  endpoint: EndpointValues,
  earlier: readonly EndpointValues[],
  ports: readonly NamedPort[],
): EndpointErrors {
  const errors: EndpointErrors = {};
  if (!ports.some(({ name }) => name === endpoint.portName)) {
    errors.portName = 'Choose a port of the task definition.';
  } else if (earlier.some(({ portName }) => portName === endpoint.portName)) {
    errors.portName = 'This port is already in the list.';
  }
  if (endpoint.discoveryName && !DISCOVERY_NAME_PATTERN.test(endpoint.discoveryName)) {
    errors.discoveryName =
      'Use up to 64 lowercase letters, numbers, underscores and hyphens, not starting with a hyphen.';
  }
  if (endpoint.dnsName && !DNS_NAME_PATTERN.test(endpoint.dnsName)) {
    errors.dnsName =
      'Use up to 127 lowercase letters, numbers, underscores, hyphens and periods, not starting with a hyphen.';
  }
  errors.port = validatePort(endpoint, earlier);
  return errors;
}

export function validateServiceConnect(
  values: ServiceConnectValues,
  ports: readonly NamedPort[],
): ServiceConnectErrors {
  if (!values.enabled) return NO_SERVICE_CONNECT_ERRORS;
  const namespace = validateNamespace(values.namespace);
  if (values.mode === 'client') return { namespace, rows: [] };
  return {
    namespace,
    endpoints: values.endpoints.length === 0 ? 'Add at least one port mapping.' : undefined,
    rows: values.endpoints.map((endpoint, index) =>
      validateEndpoint(endpoint, values.endpoints.slice(0, index), ports),
    ),
  };
}

export function hasServiceConnectErrors(errors: ServiceConnectErrors): boolean {
  return (
    errors.namespace !== undefined ||
    errors.endpoints !== undefined ||
    errors.rows.some((row) => Object.values(row).some((message) => message !== undefined))
  );
}

export function toServiceConnectInput(
  values: ServiceConnectValues,
): ServiceConnectInput | undefined {
  if (!values.enabled) return undefined;
  return {
    namespace: values.namespace.trim(),
    endpoints:
      values.mode === 'client'
        ? []
        : values.endpoints.map((endpoint) => ({
            portName: endpoint.portName ?? '',
            discoveryName: endpoint.discoveryName || undefined,
            dnsName: endpoint.dnsName || undefined,
            port: endpoint.port.trim() ? Number(endpoint.port) : undefined,
            isNew: endpoint.portName !== endpoint.loadedPortName || undefined,
          })),
  };
}
