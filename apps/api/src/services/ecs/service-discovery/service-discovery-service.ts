import type { Service, ServiceRegistry } from '@aws-sdk/client-ecs';
import {
  CreateServiceCommand,
  DeleteServiceCommand,
  DiscoverInstancesCommand,
  GetNamespaceCommand,
  GetServiceCommand,
  ListServicesCommand,
  type DnsConfig,
  type HttpInstanceSummary,
  type ServiceSummary as SdkServiceSummary,
} from '@aws-sdk/client-servicediscovery';
import type { OnFailure } from '../../shared/with-rollback.js';
import {
  ensureDnsNamespace,
  listNamespaces,
  type NamespaceSummary,
} from '../cloud-map/namespaces-service.js';
import { arnName, conflict, notFound } from '../ecs-common.js';
import type { EcsContext } from '../ecs-context.js';
import type {
  NewDiscoveryServiceInput,
  ServiceDiscoveryInput,
} from './service-discovery-schema.js';

const MAX_INSTANCES = 100;

/** What an ECS service says about its registry: the Cloud Map service its tasks register in. */
export interface ServiceDiscoverySettings {
  serviceId: string;
  containerName: string | null;
  containerPort: number | null;
}

export interface DiscoveryServiceSummary {
  id: string;
  arn: string;
  name: string;
  namespaceName: string;
  /** A or SRV; empty in a namespace that answers API calls only. */
  recordTypes: string[];
  ttlSeconds: number | null;
}

export interface DiscoveryInstance {
  /** The ID of the task. */
  id: string;
  /** Several services can register in one Cloud Map service, also from different clusters. */
  clusterName: string | null;
  serviceName: string | null;
  ipv4Address: string | null;
  port: number | null;
  healthStatus: string | null;
}

export interface DiscoveryServiceDetail extends DiscoveryServiceSummary {
  instances: DiscoveryInstance[];
}

/** ECS takes one registry per service. */
export function toServiceDiscoverySettings(service: Service): ServiceDiscoverySettings | null {
  const registry = service.serviceRegistries?.[0];
  if (!registry?.registryArn) return null;
  return {
    serviceId: arnName(registry.registryArn),
    containerName: registry.containerName ?? null,
    containerPort: registry.containerPort ?? null,
  };
}

function toDiscoveryServiceSummary(
  service: { Id?: string; Arn?: string; Name?: string; DnsConfig?: DnsConfig },
  namespaceName: string,
): DiscoveryServiceSummary {
  const records = service.DnsConfig?.DnsRecords ?? [];
  return {
    id: service.Id ?? '',
    arn: service.Arn ?? '',
    name: service.Name ?? '',
    namespaceName,
    recordTypes: records.map((record) => record.Type ?? ''),
    ttlSeconds: records[0]?.TTL ?? null,
  };
}

function toDiscoveryInstance(instance: HttpInstanceSummary): DiscoveryInstance {
  const attributes = instance.Attributes ?? {};
  const port = attributes.AWS_INSTANCE_PORT;
  return {
    id: instance.InstanceId ?? '',
    clusterName: attributes.ECS_CLUSTER_NAME ?? null,
    serviceName: attributes.ECS_SERVICE_NAME ?? null,
    ipv4Address: attributes.AWS_INSTANCE_IPV4 ?? null,
    port: port ? Number(port) : null,
    healthStatus: instance.HealthStatus ?? null,
  };
}

async function listServicesOf(
  context: EcsContext,
  namespace: NamespaceSummary,
): Promise<DiscoveryServiceSummary[]> {
  const services: SdkServiceSummary[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.cloudMap().send(
      new ListServicesCommand({
        Filters: [{ Name: 'NAMESPACE_ID', Values: [namespace.id], Condition: 'EQ' }],
        NextToken: nextToken,
      }),
    );
    services.push(...(response.Services ?? []));
    nextToken = response.NextToken;
  } while (nextToken);
  return services.map((service) => toDiscoveryServiceSummary(service, namespace.name));
}

/** Asked per namespace, because Cloud Map does not name the namespace of a listed service. */
export async function listDiscoveryServices(
  context: EcsContext,
): Promise<DiscoveryServiceSummary[]> {
  const namespaces = await listNamespaces(context);
  const lists = await Promise.all(
    namespaces.map((namespace) => listServicesOf(context, namespace)),
  );
  return lists.flat();
}

export async function getDiscoveryService(
  context: EcsContext,
  id: string,
): Promise<DiscoveryServiceDetail> {
  const service = await findDiscoveryService(context, id);
  const { Namespace: namespace } = await context
    .cloudMap()
    .send(new GetNamespaceCommand({ Id: service.NamespaceId }));
  const { Instances: instances } = await context.cloudMap().send(
    new DiscoverInstancesCommand({
      NamespaceName: namespace?.Name,
      ServiceName: service.Name,
      HealthStatus: 'ALL',
      MaxResults: MAX_INSTANCES,
    }),
  );
  return {
    ...toDiscoveryServiceSummary(service, namespace?.Name ?? ''),
    instances: (instances ?? []).map(toDiscoveryInstance),
  };
}

async function findDiscoveryService(context: EcsContext, id: string) {
  const missing = () =>
    notFound('ServiceNotFound', `The service discovery service ${id} does not exist.`);
  try {
    const { Service: service } = await context.cloudMap().send(new GetServiceCommand({ Id: id }));
    if (service) return service;
  } catch (error) {
    if (error instanceof Error && error.name === 'ServiceNotFound') throw missing();
    throw error;
  }
  throw missing();
}

async function createDiscoveryService(
  context: EcsContext,
  input: NewDiscoveryServiceInput,
  onFailure: OnFailure,
): Promise<string> {
  const namespaceId = await ensureDnsNamespace(context, input.namespace, input.vpcId, onFailure);
  try {
    const { Service: service } = await context.cloudMap().send(
      new CreateServiceCommand({
        Name: input.name,
        NamespaceId: namespaceId,
        DnsConfig: {
          RoutingPolicy: 'MULTIVALUE',
          DnsRecords: [{ Type: input.recordType, TTL: input.ttlSeconds }],
        },
        // ECS reports the health of the tasks itself
        HealthCheckCustomConfig: { FailureThreshold: 1 },
      }),
    );
    onFailure(() => context.cloudMap().send(new DeleteServiceCommand({ Id: service?.Id })));
    return service?.Arn ?? '';
  } catch (error) {
    if (error instanceof Error && error.name === 'ServiceAlreadyExists') {
      throw conflict(
        'DiscoveryServiceAlreadyExistsException',
        `The namespace ${input.namespace} already has a service named ${input.name}.`,
      );
    }
    throw error;
  }
}

/** Makes the namespace and the Cloud Map service when they are new, and answers what ECS is told. */
export async function prepareServiceDiscovery(
  context: EcsContext,
  { service, container }: ServiceDiscoveryInput,
  onFailure: OnFailure,
): Promise<ServiceRegistry[]> {
  const registryArn =
    service.type === 'new'
      ? await createDiscoveryService(context, service, onFailure)
      : ((await findDiscoveryService(context, service.id)).Arn ?? '');
  return [{ registryArn, containerName: container?.name, containerPort: container?.port }];
}
