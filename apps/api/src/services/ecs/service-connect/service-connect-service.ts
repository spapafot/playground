import type {
  Service,
  ServiceConnectConfiguration,
  ServiceConnectService,
} from '@aws-sdk/client-ecs';
import type { OnFailure } from '../../shared/with-rollback.js';
import { ensureNamespace } from '../cloud-map/namespaces-service.js';
import type { EcsContext } from '../ecs-context.js';
import type { ServiceConnectInput } from './service-connect-schema.js';

const PRIMARY_DEPLOYMENT = 'PRIMARY';

export interface ServiceConnectEndpoint {
  portName: string;
  discoveryName: string | null;
  dnsName: string | null;
  port: number | null;
}

export interface ServiceConnectSettings {
  /** A name or an ARN, as it was set; null when the service uses the cluster's default. */
  namespace: string | null;
  /** Empty for a client-only service. */
  endpoints: ServiceConnectEndpoint[];
}

/** ECS keeps the configuration on the deployment, not on the service. */
export function currentServiceConnect(service: Service): ServiceConnectConfiguration | undefined {
  return service.deployments?.find(({ status }) => status === PRIMARY_DEPLOYMENT)
    ?.serviceConnectConfiguration;
}

/** null means turned off. */
export function toServiceConnectSettings(service: Service): ServiceConnectSettings | null {
  const configuration = currentServiceConnect(service);
  if (!configuration?.enabled) return null;
  return {
    namespace: configuration.namespace ?? null,
    endpoints: (configuration.services ?? []).map((endpoint) => {
      // The form has fields for one alias; an update keeps the others
      const alias = endpoint.clientAliases?.[0];
      return {
        portName: endpoint.portName ?? '',
        discoveryName: endpoint.discoveryName ?? null,
        dnsName: alias?.dnsName ?? null,
        port: alias?.port ?? null,
      };
    }),
  };
}

type EndpointInput = ServiceConnectInput['endpoints'][number];

/** Changes only what the form shows: a timeout, TLS or a second alias has no field there. */
function mergeEndpoint(
  { portName, discoveryName, dnsName, port }: EndpointInput,
  current: ServiceConnectService | undefined,
): ServiceConnectService {
  const [firstAlias, ...otherAliases] = current?.clientAliases ?? [];
  return {
    ...current,
    portName,
    discoveryName,
    clientAliases: [{ ...firstAlias, port, dnsName }, ...otherAliases],
  };
}

/**
 * Makes the namespace when it does not exist yet, and answers what ECS is told. UpdateService
 * replaces the whole configuration, so an update passes the current one. Endpoints are matched by
 * their port name, and one that was removed takes its settings with it.
 */
export async function prepareServiceConnect(
  context: EcsContext,
  input: ServiceConnectInput,
  onFailure: OnFailure,
  current?: ServiceConnectConfiguration,
): Promise<ServiceConnectConfiguration> {
  await ensureNamespace(context, input.namespace, onFailure);
  return {
    ...current,
    enabled: true,
    namespace: input.namespace,
    services: input.endpoints.map((endpoint) =>
      mergeEndpoint(
        endpoint,
        current?.services?.find(({ portName }) => portName === endpoint.portName),
      ),
    ),
  };
}
