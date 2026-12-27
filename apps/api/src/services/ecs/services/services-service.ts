import {
  CreateServiceCommand,
  DeleteServiceCommand,
  DescribeServicesCommand,
  ListServicesCommand,
  UpdateServiceCommand,
  type CreateServiceCommandInput,
  type DeploymentConfiguration,
  type Deployment as SdkDeployment,
  type LoadBalancer,
  type Service,
  type ServiceConnectConfiguration,
  type ServiceEvent as SdkServiceEvent,
  type ServiceRegistry,
} from '@aws-sdk/client-ecs';
import { withRollback, type OnFailure } from '../../shared/with-rollback.js';
import {
  arnName,
  chunk,
  conflict,
  fromSdkNetwork,
  fromSdkStrategy,
  fromSdkTags,
  notFound,
  replaceTags,
  taskDefinitionName,
  toIso,
  toOptionalSdkTags,
  toSdkCompute,
  toSdkNetwork,
  type CapacityProviderStrategyItem,
  type ComputeInput,
  type NetworkInput,
  type NetworkSettings,
  type TagMap,
} from '../ecs-common.js';
import type { AutoScalingInput } from '../auto-scaling/auto-scaling-schema.js';
import { removeAutoScaling, setAutoScaling } from '../auto-scaling/auto-scaling-service.js';
import { namespaceName } from '../cloud-map/namespaces-service.js';
import type { EcsContext } from '../ecs-context.js';
import { explainEmulatorLimit } from '../emulator-limit.js';
import type { LoadBalancingInput } from '../load-balancing/load-balancing-schema.js';
import {
  prepareLoadBalancing,
  toServiceLoadBalancers,
  type ServiceLoadBalancer,
} from '../load-balancing/load-balancing-service.js';
import type { ServiceConnectInput } from '../service-connect/service-connect-schema.js';
import {
  currentServiceConnect,
  prepareServiceConnect,
  releaseDiscoveryNames,
  toServiceConnectSettings,
  type ServiceConnectSettings,
} from '../service-connect/service-connect-service.js';
import type { ServiceDiscoveryInput } from '../service-discovery/service-discovery-schema.js';
import {
  prepareServiceDiscovery,
  toServiceDiscoverySettings,
  type ServiceDiscoverySettings,
} from '../service-discovery/service-discovery-service.js';

const DESCRIBE_SERVICES_LIMIT = 10;
const INACTIVE_STATUS = 'INACTIVE';
const PRIMARY_DEPLOYMENT = 'PRIMARY';

export interface ServiceSummary {
  serviceName: string;
  serviceArn: string;
  clusterName: string;
  status: string;
  schedulingStrategy: string | null;
  desiredCount: number;
  runningCount: number;
  pendingCount: number;
  launchType: string | null;
  capacityProviderStrategy: CapacityProviderStrategyItem[];
  /** "family:revision" */
  taskDefinition: string | null;
  /** The rollout state of the PRIMARY deployment: IN_PROGRESS, COMPLETED or FAILED. */
  rolloutState: string | null;
  createdAt: string | null;
}

export interface ServiceDeployment {
  id: string;
  status: string;
  rolloutState: string | null;
  rolloutStateReason: string | null;
  taskDefinition: string | null;
  desiredCount: number;
  pendingCount: number;
  runningCount: number;
  failedTasks: number;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ServiceEvent {
  id: string;
  createdAt: string | null;
  message: string;
}

export interface DeploymentSettings {
  minimumHealthyPercent: number | null;
  maximumPercent: number | null;
  circuitBreaker: { enable: boolean; rollback: boolean };
  strategy: string | null;
}

export interface ServiceDetail extends ServiceSummary {
  platformVersion: string | null;
  platformFamily: string | null;
  deploymentConfiguration: DeploymentSettings;
  networkConfiguration: NetworkSettings | null;
  loadBalancers: ServiceLoadBalancer[];
  healthCheckGracePeriodSeconds: number | null;
  /** null while Service Connect is turned off. */
  serviceConnect: ServiceConnectSettings | null;
  /** null while the tasks register nowhere. */
  serviceDiscovery: ServiceDiscoverySettings | null;
  deployments: ServiceDeployment[];
  /** Newest first, as DescribeServices answers them. */
  events: ServiceEvent[];
  createdBy: string | null;
  enableExecuteCommand: boolean;
  tags: TagMap;
}

export interface DeploymentInput {
  minimumHealthyPercent: number;
  maximumPercent: number;
  circuitBreaker: { enable: boolean; rollback: boolean };
}

export interface CreateServiceInput extends ComputeInput {
  serviceName: string;
  /** "family:revision" or a family, whose latest ACTIVE revision ECS uses. */
  taskDefinition: string;
  desiredCount: number;
  deployment: DeploymentInput;
  network?: NetworkInput;
  loadBalancing?: LoadBalancingInput;
  serviceConnect?: ServiceConnectInput;
  serviceDiscovery?: ServiceDiscoveryInput;
  autoScaling?: AutoScalingInput;
  tags: TagMap;
}

export interface UpdateServiceInput {
  desiredCount?: number;
  taskDefinition?: string;
  forceNewDeployment?: boolean;
  deployment?: DeploymentInput;
  network?: NetworkInput;
  /** null takes the service out of its load balancers; left out, they stay as they are. */
  loadBalancing?: LoadBalancingInput | null;
  /** null turns Service Connect off; left out, it stays as it is. */
  serviceConnect?: ServiceConnectInput | null;
  /** null takes the service out of its registry; left out, it stays as it is. */
  serviceDiscovery?: ServiceDiscoveryInput | null;
  /** Changes the grace period of a service that keeps its load balancers. */
  healthCheckGracePeriodSeconds?: number;
}

function primaryDeployment(service: Service): SdkDeployment | undefined {
  return service.deployments?.find((deployment) => deployment.status === PRIMARY_DEPLOYMENT);
}

export function toServiceSummary(service: Service): ServiceSummary {
  return {
    serviceName: service.serviceName ?? arnName(service.serviceArn),
    serviceArn: service.serviceArn ?? '',
    clusterName: arnName(service.clusterArn),
    status: service.status ?? '',
    schedulingStrategy: service.schedulingStrategy ?? null,
    desiredCount: service.desiredCount ?? 0,
    runningCount: service.runningCount ?? 0,
    pendingCount: service.pendingCount ?? 0,
    launchType: service.launchType ?? null,
    capacityProviderStrategy: fromSdkStrategy(service.capacityProviderStrategy),
    taskDefinition: taskDefinitionName(service.taskDefinition),
    rolloutState: primaryDeployment(service)?.rolloutState ?? null,
    createdAt: toIso(service.createdAt),
  };
}

function toDeployment(deployment: SdkDeployment): ServiceDeployment {
  return {
    id: deployment.id ?? '',
    status: deployment.status ?? '',
    rolloutState: deployment.rolloutState ?? null,
    rolloutStateReason: deployment.rolloutStateReason ?? null,
    taskDefinition: taskDefinitionName(deployment.taskDefinition),
    desiredCount: deployment.desiredCount ?? 0,
    pendingCount: deployment.pendingCount ?? 0,
    runningCount: deployment.runningCount ?? 0,
    failedTasks: deployment.failedTasks ?? 0,
    createdAt: toIso(deployment.createdAt),
    updatedAt: toIso(deployment.updatedAt),
  };
}

function toEvent(event: SdkServiceEvent): ServiceEvent {
  return { id: event.id ?? '', createdAt: toIso(event.createdAt), message: event.message ?? '' };
}

function toDeploymentSettings(
  configuration: DeploymentConfiguration | undefined,
): DeploymentSettings {
  const circuitBreaker = configuration?.deploymentCircuitBreaker;
  return {
    minimumHealthyPercent: configuration?.minimumHealthyPercent ?? null,
    maximumPercent: configuration?.maximumPercent ?? null,
    circuitBreaker: {
      enable: circuitBreaker?.enable ?? false,
      rollback: circuitBreaker?.rollback ?? false,
    },
    strategy: configuration?.strategy ?? null,
  };
}

function byNewest(first: { createdAt: string | null }, second: { createdAt: string | null }) {
  return (second.createdAt ?? '').localeCompare(first.createdAt ?? '');
}

export function toServiceDetail(service: Service): ServiceDetail {
  return {
    ...toServiceSummary(service),
    platformVersion: service.platformVersion ?? null,
    platformFamily: service.platformFamily ?? null,
    deploymentConfiguration: toDeploymentSettings(service.deploymentConfiguration),
    networkConfiguration: fromSdkNetwork(service.networkConfiguration),
    loadBalancers: toServiceLoadBalancers(service.loadBalancers),
    healthCheckGracePeriodSeconds: service.healthCheckGracePeriodSeconds ?? null,
    serviceConnect: toServiceConnectSettings(service),
    serviceDiscovery: toServiceDiscoverySettings(service),
    deployments: (service.deployments ?? []).map(toDeployment).sort(byNewest),
    events: (service.events ?? []).map(toEvent).sort(byNewest),
    createdBy: service.createdBy ?? null,
    enableExecuteCommand: service.enableExecuteCommand ?? false,
    tags: fromSdkTags(service.tags),
  };
}

async function listServiceArns(context: EcsContext, clusterName: string): Promise<string[]> {
  const arns: string[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .ecs()
      .send(new ListServicesCommand({ cluster: clusterName, nextToken }));
    arns.push(...(response.serviceArns ?? []));
    nextToken = response.nextToken;
  } while (nextToken);
  return arns;
}

/** The cluster's active and draining services; deleted (INACTIVE) ones are not listed. */
export async function listServices(
  context: EcsContext,
  clusterName: string,
): Promise<ServiceSummary[]> {
  const arns = await listServiceArns(context, clusterName);
  const batches = await Promise.all(
    chunk(arns, DESCRIBE_SERVICES_LIMIT).map((services) =>
      context.ecs().send(new DescribeServicesCommand({ cluster: clusterName, services })),
    ),
  );
  return batches
    .flatMap((batch) => batch.services ?? [])
    .filter((service) => service.status !== INACTIVE_STATUS)
    .map(toServiceSummary);
}

/**
 * DescribeServices answers a MISSING failure for an unknown name, and a deleted service stays
 * described as INACTIVE for a while; both read as not found.
 */
async function findService(
  context: EcsContext,
  clusterName: string,
  serviceName: string,
): Promise<Service | undefined> {
  const response = await context.ecs().send(
    new DescribeServicesCommand({
      cluster: clusterName,
      services: [serviceName],
      include: ['TAGS'],
    }),
  );
  return response.services?.find((candidate) => candidate.status !== INACTIVE_STATUS);
}

async function describeService(
  context: EcsContext,
  clusterName: string,
  serviceName: string,
): Promise<Service> {
  const service = await findService(context, clusterName, serviceName);
  if (!service) {
    throw notFound(
      'ServiceNotFoundException',
      `The service ${serviceName} does not exist in the cluster ${clusterName}.`,
    );
  }
  return service;
}

export async function getService(
  context: EcsContext,
  clusterName: string,
  serviceName: string,
): Promise<ServiceDetail> {
  const detail = toServiceDetail(await describeService(context, clusterName, serviceName));
  const { serviceConnect } = detail;
  if (!serviceConnect?.namespace) return detail;
  const namespace = await namespaceName(context, serviceConnect.namespace);
  return { ...detail, serviceConnect: { ...serviceConnect, namespace } };
}

function toSdkDeploymentConfiguration(deployment: DeploymentInput): DeploymentConfiguration {
  return {
    minimumHealthyPercent: deployment.minimumHealthyPercent,
    maximumPercent: deployment.maximumPercent,
    deploymentCircuitBreaker: {
      enable: deployment.circuitBreaker.enable,
      rollback: deployment.circuitBreaker.enable && deployment.circuitBreaker.rollback,
    },
  };
}

const NAME_TAKEN_MESSAGE = 'Creation of service was not idempotent.';

function nameTaken(serviceName: string | undefined): Error {
  return conflict(
    'ServiceAlreadyExistsException',
    `The cluster already has a service named ${serviceName}.`,
  );
}

async function sendCreateService(
  context: EcsContext,
  input: CreateServiceCommandInput,
): Promise<void> {
  try {
    await context.ecs().send(new CreateServiceCommand(input));
  } catch (error) {
    if (error instanceof Error && error.message === NAME_TAKEN_MESSAGE) {
      throw nameTaken(input.serviceName);
    }
    throw explainEmulatorLimit(error);
  }
}

export async function createService(
  context: EcsContext,
  clusterName: string,
  input: CreateServiceInput,
): Promise<ServiceDetail> {
  // ECS can answer a repeated create with the service that exists, which an undo would then delete
  if (await findService(context, clusterName, input.serviceName)) {
    throw nameTaken(input.serviceName);
  }
  await withRollback(async (onFailure) => {
    const loadBalancers = input.loadBalancing
      ? await prepareLoadBalancing(context, input.loadBalancing, onFailure)
      : undefined;
    const serviceConnectConfiguration = input.serviceConnect
      ? await prepareServiceConnect(context, input.serviceConnect, onFailure)
      : undefined;
    const serviceRegistries = input.serviceDiscovery
      ? await prepareServiceDiscovery(context, input.serviceDiscovery, onFailure)
      : undefined;
    await sendCreateService(context, {
      cluster: clusterName,
      serviceName: input.serviceName,
      taskDefinition: input.taskDefinition,
      desiredCount: input.desiredCount,
      ...toSdkCompute(input),
      deploymentConfiguration: toSdkDeploymentConfiguration(input.deployment),
      networkConfiguration: input.network ? toSdkNetwork(input.network) : undefined,
      loadBalancers,
      healthCheckGracePeriodSeconds: input.loadBalancing?.healthCheckGracePeriodSeconds,
      serviceConnectConfiguration,
      serviceRegistries,
      tags: toOptionalSdkTags(input.tags),
    });
    if (input.autoScaling) {
      onFailure(() => deleteService(context, clusterName, input.serviceName, true));
      await setAutoScaling(context, clusterName, input.serviceName, input.autoScaling);
    }
  });
  return getService(context, clusterName, input.serviceName);
}

/** UpdateService replaces the whole list, and an empty one takes the service out of them all. */
async function loadBalancersUpdate(
  context: EcsContext,
  loadBalancing: UpdateServiceInput['loadBalancing'],
  onFailure: OnFailure,
): Promise<LoadBalancer[] | undefined> {
  if (loadBalancing === undefined) return undefined;
  return loadBalancing ? prepareLoadBalancing(context, loadBalancing, onFailure) : [];
}

async function serviceConnectUpdate(
  context: EcsContext,
  serviceConnect: UpdateServiceInput['serviceConnect'],
  current: Service | undefined,
  onFailure: OnFailure,
): Promise<ServiceConnectConfiguration | undefined> {
  if (serviceConnect === undefined) return undefined;
  if (!serviceConnect) return { enabled: false };
  return prepareServiceConnect(
    context,
    serviceConnect,
    onFailure,
    current && currentServiceConnect(current),
  );
}

/** An empty list takes the service out of its registry. */
async function serviceRegistriesUpdate(
  context: EcsContext,
  serviceDiscovery: UpdateServiceInput['serviceDiscovery'],
  onFailure: OnFailure,
): Promise<ServiceRegistry[] | undefined> {
  if (serviceDiscovery === undefined) return undefined;
  return serviceDiscovery ? prepareServiceDiscovery(context, serviceDiscovery, onFailure) : [];
}

export async function updateService(
  context: EcsContext,
  clusterName: string,
  serviceName: string,
  input: UpdateServiceInput,
): Promise<ServiceDetail> {
  const connectedBefore =
    input.serviceConnect === undefined
      ? undefined
      : await describeService(context, clusterName, serviceName);
  await withRollback(async (onFailure) => {
    const loadBalancers = await loadBalancersUpdate(context, input.loadBalancing, onFailure);
    const serviceConnectConfiguration = await serviceConnectUpdate(
      context,
      input.serviceConnect,
      connectedBefore,
      onFailure,
    );
    const serviceRegistries = await serviceRegistriesUpdate(
      context,
      input.serviceDiscovery,
      onFailure,
    );
    await context.ecs().send(
      new UpdateServiceCommand({
        cluster: clusterName,
        service: serviceName,
        desiredCount: input.desiredCount,
        taskDefinition: input.taskDefinition,
        forceNewDeployment: input.forceNewDeployment,
        deploymentConfiguration: input.deployment
          ? toSdkDeploymentConfiguration(input.deployment)
          : undefined,
        networkConfiguration: input.network ? toSdkNetwork(input.network) : undefined,
        loadBalancers,
        serviceConnectConfiguration,
        serviceRegistries,
        healthCheckGracePeriodSeconds:
          input.loadBalancing?.healthCheckGracePeriodSeconds ?? input.healthCheckGracePeriodSeconds,
      }),
    );
  });
  if (connectedBefore) {
    const connectedAfter = await describeService(context, clusterName, serviceName);
    await releaseDiscoveryNames(context, connectedBefore, connectedAfter);
  }
  return getService(context, clusterName, serviceName);
}

/**
 * Without force the service is scaled to 0 first, as the console does: DeleteService refuses a
 * service whose desired count is above 0. With force ECS deletes it at once. Either way the
 * service drains its tasks and turns INACTIVE a few seconds later. Auto scaling goes first: it
 * would raise the desired count again, and it outlives the service.
 */
export async function deleteService(
  context: EcsContext,
  clusterName: string,
  serviceName: string,
  force: boolean,
): Promise<void> {
  const service = await findService(context, clusterName, serviceName);
  await removeAutoScaling(context, clusterName, serviceName);
  if (!force) {
    await context
      .ecs()
      .send(
        new UpdateServiceCommand({ cluster: clusterName, service: serviceName, desiredCount: 0 }),
      );
  }
  await context
    .ecs()
    .send(new DeleteServiceCommand({ cluster: clusterName, service: serviceName, force }));
  if (service) await releaseDiscoveryNames(context, service);
}

export async function setServiceTags(
  context: EcsContext,
  clusterName: string,
  serviceName: string,
  tags: TagMap,
): Promise<void> {
  const service = await getService(context, clusterName, serviceName);
  await replaceTags(context, service.serviceArn, tags);
}
