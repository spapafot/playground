import type { ApiError } from '../../../api/client';
import type { NamespaceSummary } from '../cloud-map/cloud-map-queries';
import type { ServiceDiscoverySettings, TaskDefinitionContainer } from '../clusters/clusters-types';
import type { DiscoveryServiceSummary } from './service-discovery-queries';

/** The service discovery settings of Create service and Update service. */

export type DiscoveryServiceMode = 'new' | 'existing';
export type DiscoveryRecordType = 'A' | 'SRV';

export interface ServiceDiscoveryValues {
  enabled: boolean;
  mode: DiscoveryServiceMode;
  namespace: string;
  name: string;
  recordType: DiscoveryRecordType;
  ttl: string;
  existingId: string | null;
  /** "<container>:<port>", for SRV records. */
  containerPort: string | null;
}

/** What the user edited; null follows the service name and the task definition. */
export type StoredServiceDiscovery = Omit<ServiceDiscoveryValues, 'name'> & {
  name: string | null;
};

/** What the form offers and checks against. */
export interface ServiceDiscoverySource {
  serviceName: string;
  vpcId: string | null;
  containerPorts: readonly string[];
  namespaces: readonly NamespaceSummary[];
  discoveryServices: readonly DiscoveryServiceSummary[];
}

/** Mirror of the "serviceDiscovery" body of the service routes. */
export interface ServiceDiscoveryInput {
  service:
    | {
        type: 'new';
        name: string;
        namespace: string;
        vpcId: string;
        recordType: DiscoveryRecordType;
        ttlSeconds: number;
      }
    | { type: 'existing'; id: string };
  container?: { name: string; port: number };
}

export interface ServiceDiscoveryErrors {
  namespace?: string;
  name?: string;
  ttl?: string;
  existingId?: string;
  containerPort?: string;
}

export const HTTP_NAMESPACE_TYPE = 'HTTP';
export const DEFAULT_SERVICE_DISCOVERY: StoredServiceDiscovery = {
  enabled: false,
  mode: 'new',
  namespace: '',
  name: null,
  recordType: 'A',
  ttl: '15',
  existingId: null,
  containerPort: null,
};

const LABEL = '[a-zA-Z0-9_](?:[a-zA-Z0-9_-]{0,61}[a-zA-Z0-9_])?';
const NAME_PATTERN = new RegExp(`^${LABEL}(?:\\.${LABEL})*$`);
const MAX_NAME_LENGTH = 127;
const MAX_NAMESPACE_LENGTH = 253;
const MAX_TTL_SECONDS = 2_147_483_647;
const WHOLE_NUMBER_PATTERN = /^\d+$/;

export function toContainerPorts(containers: readonly TaskDefinitionContainer[]): string[] {
  return containers.flatMap(({ name, portMappings }) =>
    (portMappings ?? []).flatMap(({ containerPort }) =>
      name && containerPort ? [`${name}:${containerPort}`] : [],
    ),
  );
}

export function resolveServiceDiscovery(
  stored: StoredServiceDiscovery,
  source: ServiceDiscoverySource,
): ServiceDiscoveryValues {
  return {
    ...stored,
    name: stored.name ?? source.serviceName,
    containerPort: stored.containerPort ?? source.containerPorts[0] ?? null,
  };
}

export function fromServiceDiscovery(
  settings: ServiceDiscoverySettings | null,
): StoredServiceDiscovery {
  if (!settings) return DEFAULT_SERVICE_DISCOVERY;
  return {
    ...DEFAULT_SERVICE_DISCOVERY,
    enabled: true,
    mode: 'existing',
    existingId: settings.serviceId,
    containerPort: settings.containerName
      ? `${settings.containerName}:${settings.containerPort}`
      : null,
  };
}

/** Only an SRV record names a port; an A record has the address of the task alone. */
export function needsContainerPort(
  values: ServiceDiscoveryValues,
  discoveryServices: readonly DiscoveryServiceSummary[],
): boolean {
  if (values.mode === 'new') return values.recordType === 'SRV';
  return (
    discoveryServices.find(({ id }) => id === values.existingId)?.recordTypes.includes('SRV') ??
    false
  );
}

function validateDnsNamespace(
  namespace: string,
  { namespaces, vpcId }: ServiceDiscoverySource,
): string | undefined {
  if (!namespace) return 'Choose or enter a namespace.';
  const matches = namespaces.filter(({ name, arn }) => name === namespace || arn === namespace);
  if (matches.some(({ type }) => type !== HTTP_NAMESPACE_TYPE)) return undefined;
  if (matches.length > 0) {
    return 'This namespace answers API calls only. Choose or enter one with DNS names.';
  }
  if (!NAME_PATTERN.test(namespace) || namespace.length > MAX_NAMESPACE_LENGTH) {
    return 'Enter a domain name, such as shop.local.';
  }
  return vpcId === null ? 'A new namespace needs the VPC of the service.' : undefined;
}

function validateName(name: string): string | undefined {
  if (!name) return 'Enter a service discovery name.';
  return NAME_PATTERN.test(name) && name.length <= MAX_NAME_LENGTH
    ? undefined
    : `Use up to ${MAX_NAME_LENGTH} letters, numbers, underscores and hyphens, not starting or ending with a hyphen.`;
}

function validateTtl(ttl: string): string | undefined {
  return WHOLE_NUMBER_PATTERN.test(ttl.trim()) && Number(ttl) <= MAX_TTL_SECONDS
    ? undefined
    : `Enter a whole number from 0 to ${MAX_TTL_SECONDS}.`;
}

export function validateServiceDiscovery(
  values: ServiceDiscoveryValues,
  source: ServiceDiscoverySource,
): ServiceDiscoveryErrors {
  if (!values.enabled) return {};
  const errors: ServiceDiscoveryErrors = {};
  if (values.mode === 'new') {
    errors.namespace = validateDnsNamespace(values.namespace.trim(), source);
    errors.name = validateName(values.name.trim());
    errors.ttl = validateTtl(values.ttl);
  } else if (!source.discoveryServices.some(({ id }) => id === values.existingId)) {
    errors.existingId = 'Choose a service discovery service.';
  }
  if (
    needsContainerPort(values, source.discoveryServices) &&
    !source.containerPorts.includes(values.containerPort ?? '')
  ) {
    errors.containerPort = 'Choose a container port of the task definition.';
  }
  return errors;
}

const NAME_TAKEN_CODE = 'DiscoveryServiceAlreadyExistsException';

export function isDiscoveryNameTaken(error: ApiError | null): boolean {
  return error?.code === NAME_TAKEN_CODE;
}

/** Stays until the user changes the name or the namespace that the API refused. */
export function takenNameError(
  values: ServiceDiscoveryValues,
  refused: ServiceDiscoveryInput | null,
): string | undefined {
  if (refused?.service.type !== 'new' || values.mode !== 'new') return undefined;
  const { name, namespace } = refused.service;
  return values.name.trim() === name && values.namespace.trim() === namespace
    ? `The namespace ${namespace} already has a service with this name.`
    : undefined;
}

export function hasServiceDiscoveryErrors(errors: ServiceDiscoveryErrors): boolean {
  return Object.values(errors).some((message) => message !== undefined);
}

function toContainer(containerPort: string | null): ServiceDiscoveryInput['container'] {
  const [name, port] = (containerPort ?? '').split(':');
  return name && port ? { name, port: Number(port) } : undefined;
}

export function toServiceDiscoveryInput(
  values: ServiceDiscoveryValues,
  source: ServiceDiscoverySource,
): ServiceDiscoveryInput | undefined {
  if (!values.enabled) return undefined;
  return {
    service:
      values.mode === 'new'
        ? {
            type: 'new',
            name: values.name.trim(),
            namespace: values.namespace.trim(),
            vpcId: source.vpcId ?? '',
            recordType: values.recordType,
            ttlSeconds: Number(values.ttl),
          }
        : { type: 'existing', id: values.existingId ?? '' },
    container: needsContainerPort(values, source.discoveryServices)
      ? toContainer(values.containerPort)
      : undefined,
  };
}
