import {
  type Container,
  type ContainerService,
  type ContainerServiceDeployment,
  type ContainerServiceDeploymentRequest,
  type ContainerServiceEndpoint,
  type ContainerServiceHealthCheckConfig,
  CreateContainerServiceCommand,
  CreateContainerServiceDeploymentCommand,
  DeleteContainerServiceCommand,
  GetContainerServiceDeploymentsCommand,
  GetContainerServicesCommand,
  UpdateContainerServiceCommand,
} from '@aws-sdk/client-lightsail';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { LightsailContext } from '../lightsail-context.js';
import {
  type LightsailLocation,
  type LightsailTag,
  toIso,
  toLocation,
  toSdkTags,
  toTags,
} from '../lightsail-mappers.js';
import type {
  CreateContainerServiceInput,
  CreateDeploymentInput,
  DeploymentInput,
  UpdateContainerServiceInput,
} from './containers-schemas.js';

export interface ContainerServiceStateDetail {
  /** For example CREATING_DEPLOYMENT; set only while PENDING, DEPLOYING or UPDATING. */
  code: string | null;
  message: string | null;
}

/** The certificate that serves a set of custom domains. */
export interface ContainerServiceDomains {
  certificateName: string;
  domainNames: string[];
}

/** A container service as the Containers cards show it. */
export interface ContainerServiceSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  /** Region-wide: the zone is "all". */
  location: LightsailLocation;
  /** nano, micro, small, medium, large or xlarge. */
  power: string | null;
  /** The catalog id, for example micro-1. */
  powerId: string | null;
  /** The number of compute nodes, 1 to 20. */
  scale: number;
  /** PENDING, READY, DEPLOYING, RUNNING, UPDATING, DELETING or DISABLED. */
  state: string;
  stateDetail: ContainerServiceStateDetail | null;
  isDisabled: boolean;
  /** The public URL; the emulator serves it under its own endpoint. */
  url: string | null;
  publicDomainNames: ContainerServiceDomains[];
  currentDeploymentVersion: number | null;
  tags: LightsailTag[];
}

export interface ContainerHealthCheck {
  path: string | null;
  successCodes: string | null;
  healthyThreshold: number | null;
  unhealthyThreshold: number | null;
  timeoutSeconds: number | null;
  intervalSeconds: number | null;
}

export interface ContainerPublicEndpoint {
  containerName: string;
  containerPort: number;
  healthCheck: ContainerHealthCheck | null;
}

export interface ContainerPort {
  port: number;
  /** HTTP, HTTPS, TCP or UDP. */
  protocol: string;
}

export interface ContainerEnvironmentVariable {
  key: string;
  value: string;
}

/** One container of a deployment; the SDK's maps become lists in a stable order. */
export interface DeploymentContainer {
  containerName: string;
  image: string;
  command: string[];
  environment: ContainerEnvironmentVariable[];
  /** By port number. */
  ports: ContainerPort[];
}

export interface ContainerDeployment {
  version: number;
  /** ACTIVATING, ACTIVE, INACTIVE or FAILED. */
  state: string;
  /** By container name. */
  containers: DeploymentContainer[];
  publicEndpoint: ContainerPublicEndpoint | null;
  createdAt: string | null;
}

/** The container service page: the summary plus domains, the role and the deployments. */
export interface ContainerServiceDetail extends ContainerServiceSummary {
  privateDomainName: string | null;
  principalArn: string | null;
  currentDeployment: ContainerDeployment | null;
  /** The deployment being activated; null when none is pending. */
  nextDeployment: ContainerDeployment | null;
}

function byName<Item>(nameOf: (item: Item) => string): (first: Item, second: Item) => number {
  return (first, second) => nameOf(first).localeCompare(nameOf(second));
}

function toHealthCheck(
  healthCheck: ContainerServiceHealthCheckConfig | undefined,
): ContainerHealthCheck | null {
  if (!healthCheck) return null;
  return {
    path: healthCheck.path ?? null,
    successCodes: healthCheck.successCodes ?? null,
    healthyThreshold: healthCheck.healthyThreshold ?? null,
    unhealthyThreshold: healthCheck.unhealthyThreshold ?? null,
    timeoutSeconds: healthCheck.timeoutSeconds ?? null,
    intervalSeconds: healthCheck.intervalSeconds ?? null,
  };
}

function toPublicEndpoint(
  endpoint: ContainerServiceEndpoint | undefined,
): ContainerPublicEndpoint | null {
  if (!endpoint?.containerName || endpoint.containerPort === undefined) return null;
  return {
    containerName: endpoint.containerName,
    containerPort: endpoint.containerPort,
    healthCheck: toHealthCheck(endpoint.healthCheck),
  };
}

export function toDeploymentContainer(
  containerName: string,
  container: Container,
): DeploymentContainer {
  return {
    containerName,
    image: container.image ?? '',
    command: container.command ?? [],
    // Environment variables keep the order they were given in
    environment: Object.entries(container.environment ?? {}).map(([key, value]) => ({
      key,
      value,
    })),
    ports: Object.entries(container.ports ?? {})
      .map(([port, protocol]) => ({ port: Number(port), protocol: String(protocol) }))
      .sort((first, second) => first.port - second.port),
  };
}

export function toContainerDeployment(deployment: ContainerServiceDeployment): ContainerDeployment {
  return {
    version: deployment.version ?? 0,
    state: deployment.state ?? 'unknown',
    containers: Object.entries(deployment.containers ?? {})
      .map(([containerName, container]) => toDeploymentContainer(containerName, container))
      .sort(byName((container) => container.containerName)),
    publicEndpoint: toPublicEndpoint(deployment.publicEndpoint),
    createdAt: toIso(deployment.createdAt),
  };
}

export function toContainerServiceSummary(
  service: ContainerService,
  region: string,
): ContainerServiceSummary {
  return {
    name: service.containerServiceName ?? '',
    arn: service.arn ?? null,
    createdAt: toIso(service.createdAt),
    location: toLocation(service.location, region),
    power: service.power ?? null,
    powerId: service.powerId ?? null,
    scale: service.scale ?? 1,
    state: service.state ?? 'unknown',
    stateDetail: service.stateDetail
      ? { code: service.stateDetail.code ?? null, message: service.stateDetail.message ?? null }
      : null,
    isDisabled: service.isDisabled ?? false,
    url: service.url ?? null,
    publicDomainNames: Object.entries(service.publicDomainNames ?? {})
      .map(([certificateName, domainNames]) => ({ certificateName, domainNames }))
      .sort(byName((domains) => domains.certificateName)),
    currentDeploymentVersion: service.currentDeployment?.version ?? null,
    tags: toTags(service.tags),
  };
}

export function toContainerServiceDetail(
  service: ContainerService,
  region: string,
): ContainerServiceDetail {
  return {
    ...toContainerServiceSummary(service, region),
    privateDomainName: service.privateDomainName ?? null,
    principalArn: service.principalArn ?? null,
    currentDeployment: service.currentDeployment
      ? toContainerDeployment(service.currentDeployment)
      : null,
    nextDeployment: service.nextDeployment ? toContainerDeployment(service.nextDeployment) : null,
  };
}

/** The SDK's deployment request; empty commands and environments are left out. */
export function toSdkDeployment(deployment: DeploymentInput): ContainerServiceDeploymentRequest {
  const containers = Object.fromEntries(
    Object.entries(deployment.containers).map(([containerName, container]) => [
      containerName,
      {
        image: container.image,
        command: container.command.length > 0 ? container.command : undefined,
        environment:
          Object.keys(container.environment).length > 0 ? container.environment : undefined,
        ports: Object.keys(container.ports).length > 0 ? container.ports : undefined,
      } satisfies Container,
    ]),
  );
  return { containers, publicEndpoint: deployment.publicEndpoint };
}

export async function listContainerServices(
  context: LightsailContext,
): Promise<ContainerServiceSummary[]> {
  // GetContainerServices does not page
  const output = await context.lightsail().send(new GetContainerServicesCommand({}));
  return (output.containerServices ?? []).map((service) =>
    toContainerServiceSummary(service, context.region),
  );
}

/** A missing name answers NotFoundException (404). */
export async function getContainerService(
  context: LightsailContext,
  serviceName: string,
): Promise<ContainerServiceDetail> {
  const output = await context.lightsail().send(new GetContainerServicesCommand({ serviceName }));
  return toContainerServiceDetail(output.containerServices?.[0] ?? {}, context.region);
}

/**
 * Created PENDING; it turns READY without a deployment, or DEPLOYING and then RUNNING with one.
 * A taken name answers InvalidInputException "... already exists in us-east-1" (409).
 */
export async function createContainerService(
  context: LightsailContext,
  input: CreateContainerServiceInput,
): Promise<ContainerServiceDetail> {
  const output = await context.lightsail().send(
    new CreateContainerServiceCommand({
      serviceName: input.serviceName,
      power: input.power,
      scale: input.scale,
      tags: toSdkTags(input.tags),
      deployment: input.deployment ? toSdkDeployment(input.deployment) : undefined,
    }),
  );
  return toContainerServiceDetail(output.containerService ?? {}, context.region);
}

/**
 * Changes power and scale, or disables / enables the service; it turns UPDATING first. The power
 * and the scale are one decision, as they make the price together: `loaded` has to match both.
 */
export async function updateContainerService(
  context: LightsailContext,
  serviceName: string,
  update: UpdateContainerServiceInput,
): Promise<void> {
  if (update.loaded) {
    const { power, scale } = await getContainerService(context, serviceName);
    assertLoadedState(`The capacity of ${serviceName}`, update.loaded, { power, scale });
  }
  await context.lightsail().send(
    new UpdateContainerServiceCommand({
      serviceName,
      power: update.power,
      scale: update.scale,
      isDisabled: update.isDisabled,
    }),
  );
}

/** The service is gone at once (no DELETING state seen). */
export async function deleteContainerService(
  context: LightsailContext,
  serviceName: string,
): Promise<void> {
  await context.lightsail().send(new DeleteContainerServiceCommand({ serviceName }));
}

/** Every deployment version, newest first; older versions are INACTIVE. */
export async function listDeployments(
  context: LightsailContext,
  serviceName: string,
): Promise<ContainerDeployment[]> {
  const output = await context
    .lightsail()
    .send(new GetContainerServiceDeploymentsCommand({ serviceName }));
  return (output.deployments ?? [])
    .map(toContainerDeployment)
    .sort((first, second) => second.version - first.version);
}

/**
 * Starts a new deployment version; the service turns DEPLOYING and then RUNNING. On a disabled
 * service the version waits and is activated when the service is enabled again.
 */
export async function createDeployment(
  context: LightsailContext,
  serviceName: string,
  { loadedVersion, ...deployment }: CreateDeploymentInput,
): Promise<ContainerServiceDetail> {
  if (loadedVersion !== undefined) {
    const { nextDeployment, currentDeployment } = await getContainerService(context, serviceName);
    const version = nextDeployment?.version ?? currentDeployment?.version ?? null;
    assertLoadedState(`The deployment of ${serviceName}`, loadedVersion, version);
  }
  const output = await context
    .lightsail()
    .send(
      new CreateContainerServiceDeploymentCommand({ serviceName, ...toSdkDeployment(deployment) }),
    );
  return toContainerServiceDetail(output.containerService ?? {}, context.region);
}
