import type {
  Service,
  ServiceConnectConfiguration,
  ServiceConnectService,
} from '@aws-sdk/client-ecs';
import { DeleteServiceCommand } from '@aws-sdk/client-servicediscovery';
import type { OnFailure } from '../../shared/with-rollback.js';
import { ensureNamespace } from '../cloud-map/namespaces-service.js';
import { arnName } from '../ecs-common.js';
import type { EcsContext } from '../ecs-context.js';
import type { ServiceConnectInput } from './service-connect-schema.js';

const PRIMARY_DEPLOYMENT = 'PRIMARY';

export interface ServiceConnectEndpoint {
  portName: string;
  discoveryName: string | null;
  dnsName: string | null;
  /** null for an endpoint without a client alias. */
  port: number | null;
  /** The endpoint has settings that the form has no field for. */
  hasOtherSettings: boolean;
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

function hasOtherSettings(endpoint: ServiceConnectService): boolean {
  const { timeout, tls, ingressPortOverride } = endpoint;
  const [alias, ...otherAliases] = endpoint.clientAliases ?? [];
  const settings = [timeout, tls, ingressPortOverride, alias?.testTrafficRules];
  return otherAliases.length > 0 || settings.some((setting) => setting !== undefined);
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
        hasOtherSettings: hasOtherSettings(endpoint),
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
  const clientAliases =
    port === undefined ? otherAliases : [{ ...firstAlias, port, dnsName }, ...otherAliases];
  return {
    ...current,
    portName,
    discoveryName,
    clientAliases: clientAliases.length > 0 ? clientAliases : undefined,
  };
}

/**
 * Makes the namespace when it does not exist yet, and answers what ECS is told. UpdateService
 * replaces the whole configuration, so an update passes the current one. Endpoints are matched by
 * their port name, and one that was removed takes its settings with it, also when the same port was
 * added again.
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
        endpoint.isNew
          ? undefined
          : current?.services?.find(({ portName }) => portName === endpoint.portName),
      ),
    ),
  };
}

function publishedServiceArns(service: Service | undefined): string[] {
  const deployment = service?.deployments?.find(({ status }) => status === PRIMARY_DEPLOYMENT);
  return (deployment?.serviceConnectResources ?? []).flatMap(
    ({ discoveryArn }) => discoveryArn ?? [],
  );
}

/**
 * Deletes the Cloud Map services that ECS made for the endpoints a service had `before` and does
 * not have `after`. The emulator leaves them in the namespace, and then refuses their discovery
 * names to every service, also to the one that had them.
 */
export async function releaseDiscoveryNames(
  context: EcsContext,
  before: Service,
  after?: Service,
): Promise<void> {
  const inUse = publishedServiceArns(after);
  for (const arn of publishedServiceArns(before).filter((entry) => !inUse.includes(entry))) {
    // The service has changed by now, and a name that stays taken only matters to the next one
    await context
      .cloudMap()
      .send(new DeleteServiceCommand({ Id: arnName(arn) }))
      .catch(() => undefined);
  }
}
