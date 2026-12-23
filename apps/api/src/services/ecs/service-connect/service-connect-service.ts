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

/** ECS keeps the configuration on the deployment, not on the service. null means turned off. */
export function toServiceConnectSettings(service: Service): ServiceConnectSettings | null {
  const configuration = service.deployments?.find(
    ({ status }) => status === PRIMARY_DEPLOYMENT,
  )?.serviceConnectConfiguration;
  if (!configuration?.enabled) return null;
  return {
    namespace: configuration.namespace ?? null,
    endpoints: (configuration.services ?? []).map((endpoint) => {
      // ECS takes one client alias per endpoint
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

/** Makes the namespace when it does not exist yet, and answers what ECS is told. */
export async function prepareServiceConnect(
  context: EcsContext,
  input: ServiceConnectInput,
  onFailure: OnFailure,
): Promise<ServiceConnectConfiguration> {
  await ensureNamespace(context, input.namespace, onFailure);
  return {
    enabled: true,
    namespace: input.namespace,
    services: input.endpoints.map(({ portName, discoveryName, dnsName, port }) => ({
      portName,
      discoveryName,
      clientAliases: [{ port, dnsName }],
    })),
  };
}
