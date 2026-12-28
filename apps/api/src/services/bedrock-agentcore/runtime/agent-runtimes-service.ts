import {
  type AgentManagedRuntimeType,
  type AgentRuntime,
  type AgentRuntimeArtifact,
  type AgentRuntimeEndpoint,
  CreateAgentRuntimeCommand,
  CreateAgentRuntimeEndpointCommand,
  DeleteAgentRuntimeCommand,
  DeleteAgentRuntimeEndpointCommand,
  GetAgentRuntimeCommand,
  type GetAgentRuntimeCommandOutput,
  GetAgentRuntimeEndpointCommand,
  type GetAgentRuntimeEndpointResponse,
  type GetAgentRuntimeResponse,
  type LifecycleConfiguration,
  ListAgentRuntimeEndpointsCommand,
  ListAgentRuntimesCommand,
  ListAgentRuntimeVersionsCommand,
  type ProtocolConfiguration,
  UpdateAgentRuntimeCommand,
  UpdateAgentRuntimeEndpointCommand,
  type UpdateAgentRuntimeRequest,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { readBack } from '../../shared/read-back.js';
import type { AgentCoreContext } from '../agentcore-context.js';
import {
  type AuthorizerInput,
  type JwtAuthorizerDto,
  toAuthorizerConfiguration,
  toJwtAuthorizerDto,
} from '../shared/jwt-authorizer.js';
import {
  type NetworkInput,
  toNetworkConfiguration,
  toVpcDto,
  type VpcDto,
} from '../shared/network.js';
import { assertCapacityProviderExists } from '../shared/referenced-resources.js';
import { tagsOrNone } from '../shared/tags-service.js';
import { withoutKeys } from '../shared/without-keys.js';
import {
  type FileSystemDto,
  toFileSystemConfigurations,
  toFileSystemDtos,
} from './file-systems.js';
import { type PortRangeDto, toAllowedPorts, toPortRangeDtos } from './server-ports.js';

/** The protocols the SDK offers; the emulator accepts each of them. */
export const SERVER_PROTOCOLS = ['HTTP', 'MCP', 'A2A', 'AGUI'] as const;
export type ServerProtocolName = (typeof SERVER_PROTOCOLS)[number];

/** V2 loads the container image before a session starts. */
export const PLATFORM_VERSIONS = ['V1', 'V2'] as const;

export const SESSION_TIMES_MESSAGE =
  'The idle session timeout cannot be longer than the maximum lifetime.';
const HTTP_BAD_REQUEST = 400;

/** The name the service gives the endpoint every agent runtime is created with. */
export const DEFAULT_ENDPOINT_NAME = 'DEFAULT';

/** One row of the agents list (ListAgentRuntimes). */
export interface AgentRuntimeSummaryDto {
  id: string;
  arn: string;
  name: string;
  /** The latest version, for example "3". */
  version: string;
  description: string | null;
  status: string | null;
  updatedAt: string | null;
}

/** The zip archive of an agent that runs code instead of a container image. */
export interface CodeArtifactDto {
  bucket: string;
  key: string;
  versionId: string | null;
  /** For example "PYTHON_3_13". */
  runtime: string;
  entryPoint: string[];
}

/** One version of an agent runtime (GetAgentRuntime). */
export interface AgentRuntimeDto extends AgentRuntimeSummaryDto {
  createdAt: string | null;
  failureReason: string | null;
  roleArn: string | null;
  /** The ECR image of a container artifact; null for a code artifact. */
  containerUri: string | null;
  code: CodeArtifactDto | null;
  networkMode: string | null;
  /** Set in network mode VPC. */
  vpc: VpcDto | null;
  platformVersion: string | null;
  serverProtocol: string | null;
  /** Null for the default of the protocol, as is the path. */
  serverPort: number | null;
  serverPath: string | null;
  /** The ports that the URL of a session reaches. Empty without remote access. */
  allowedPorts: PortRangeDto[];
  fileSystems: FileSystemDto[];
  /** Null when callers sign with AWS credentials. */
  jwt: JwtAuthorizerDto | null;
  environmentVariables: Record<string, string>;
  workloadIdentityArn: string | null;
  idleSessionTimeoutSeconds: number | null;
  maxLifetimeSeconds: number | null;
  capacityProviderArn: string | null;
}

export interface AgentRuntimeEndpointDto {
  id: string;
  name: string;
  arn: string;
  status: string | null;
  /** The version the endpoint serves; null until it is first ready. */
  liveVersion: string | null;
  /** The version the endpoint is moving to. */
  targetVersion: string | null;
  description: string | null;
  failureReason: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

/** What an agent runs: an image, or a zip archive in S3. */
export type AgentSourceInput =
  | { type: 'CONTAINER'; containerUri: string }
  | {
      type: 'CODE';
      bucket: string;
      key: string;
      versionId?: string;
      runtime: string;
      entryPoint: string[];
    };

/** Omitted: the service's default, or the stored time. */
interface SessionTimes {
  idleSessionTimeoutSeconds?: number;
  maxLifetimeSeconds?: number;
}

/** What a new agent is made of. */
export interface AgentRuntimeConfigurationInput extends SessionTimes {
  description?: string;
  source: AgentSourceInput;
  roleArn: string;
  network: NetworkInput;
  platformVersion?: string;
  serverProtocol: ServerProtocolName;
  /** Null and omitted: the default of the protocol, or for an update, null alone. */
  serverPort?: number | null;
  serverPath?: string | null;
  allowedPorts?: PortRangeDto[];
  fileSystems?: FileSystemDto[];
  authorizer: AuthorizerInput;
  environmentVariables: Record<string, string>;
}

export interface CreateAgentRuntimeInput extends AgentRuntimeConfigurationInput {
  name: string;
  capacityProviderArn?: string;
  tags?: Record<string, string>;
}

/** What the user changed in the environment variables; every other variable stays. */
export interface EnvironmentVariableChanges {
  set: Record<string, string>;
  remove: string[];
}

/**
 * The settings that are saved as a whole, as the page was opened with them. Each is compared only
 * when the same request changes it.
 */
export interface LoadedAgentSettings {
  source?: unknown;
  network?: unknown;
  jwt?: unknown;
  /** The idle timeout has to fit into the lifetime. */
  sessionTimes?: unknown;
  allowedPorts?: unknown;
  fileSystems?: unknown;
  capacityProviderArn?: string | null;
}

/** Only what the user changed; the new version keeps everything else of the current one. */
export interface UpdateAgentRuntimeInput extends Partial<
  Omit<AgentRuntimeConfigurationInput, 'environmentVariables'>
> {
  environmentVariables?: EnvironmentVariableChanges;
  /** Null takes the agent off its capacity provider. */
  capacityProviderArn?: string | null;
  loaded?: LoadedAgentSettings;
}

export interface CreateEndpointInput {
  name: string;
  /** Omitted: the latest version. */
  version?: string;
  description?: string;
}

/** A field that is left out keeps its value. */
export interface UpdateEndpointInput {
  version?: string;
  /** Not empty: the service has no way to remove a description. */
  description?: string;
}

function toIsoString(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

/** The emulator answers "" for a runtime created without a description. */
function optionalText(text: string | undefined): string | null {
  return text ? text : null;
}

export function toAgentRuntimeSummaryDto(runtime: AgentRuntime): AgentRuntimeSummaryDto {
  return {
    id: runtime.agentRuntimeId ?? '',
    arn: runtime.agentRuntimeArn ?? '',
    name: runtime.agentRuntimeName ?? runtime.agentRuntimeId ?? '',
    version: runtime.agentRuntimeVersion ?? '',
    description: optionalText(runtime.description),
    status: runtime.status ?? null,
    updatedAt: toIsoString(runtime.lastUpdatedAt),
  };
}

function toCodeArtifactDto(artifact: AgentRuntimeArtifact | undefined): CodeArtifactDto | null {
  const configuration = artifact?.codeConfiguration;
  if (!configuration) return null;
  return {
    bucket: configuration.code?.s3?.bucket ?? '',
    key: configuration.code?.s3?.prefix ?? '',
    versionId: configuration.code?.s3?.versionId ?? null,
    runtime: configuration.runtime ?? '',
    entryPoint: configuration.entryPoint ?? [],
  };
}

export function toAgentRuntimeDto(runtime: GetAgentRuntimeResponse): AgentRuntimeDto {
  return {
    id: runtime.agentRuntimeId ?? '',
    arn: runtime.agentRuntimeArn ?? '',
    name: runtime.agentRuntimeName ?? runtime.agentRuntimeId ?? '',
    version: runtime.agentRuntimeVersion ?? '',
    description: optionalText(runtime.description),
    status: runtime.status ?? null,
    updatedAt: toIsoString(runtime.lastUpdatedAt),
    createdAt: toIsoString(runtime.createdAt),
    failureReason: optionalText(runtime.failureReason),
    roleArn: optionalText(runtime.roleArn),
    containerUri: runtime.agentRuntimeArtifact?.containerConfiguration?.containerUri ?? null,
    code: toCodeArtifactDto(runtime.agentRuntimeArtifact),
    networkMode: runtime.networkConfiguration?.networkMode ?? null,
    vpc: toVpcDto(runtime.networkConfiguration),
    platformVersion: optionalText(runtime.platformVersion),
    serverProtocol: runtime.protocolConfiguration?.serverProtocol ?? null,
    serverPort: runtime.protocolConfiguration?.port ?? null,
    serverPath: optionalText(runtime.protocolConfiguration?.path),
    allowedPorts: toPortRangeDtos(runtime.allowedPorts),
    fileSystems: toFileSystemDtos(runtime.filesystemConfigurations),
    jwt: toJwtAuthorizerDto(runtime.authorizerConfiguration),
    environmentVariables: { ...(runtime.environmentVariables ?? {}) },
    workloadIdentityArn: runtime.workloadIdentityDetails?.workloadIdentityArn ?? null,
    idleSessionTimeoutSeconds: runtime.lifecycleConfiguration?.idleRuntimeSessionTimeout ?? null,
    maxLifetimeSeconds: runtime.lifecycleConfiguration?.maxLifetime ?? null,
    capacityProviderArn: runtime.capacityProviderConfiguration?.capacityProviderArn ?? null,
  };
}

export function toAgentRuntimeEndpointDto(
  endpoint: AgentRuntimeEndpoint | GetAgentRuntimeEndpointResponse,
): AgentRuntimeEndpointDto {
  return {
    id: endpoint.id ?? '',
    name: endpoint.name ?? '',
    arn: endpoint.agentRuntimeEndpointArn ?? '',
    status: endpoint.status ?? null,
    liveVersion: endpoint.liveVersion ?? null,
    targetVersion: endpoint.targetVersion ?? null,
    description: optionalText(endpoint.description),
    failureReason: 'failureReason' in endpoint ? optionalText(endpoint.failureReason) : null,
    createdAt: toIsoString(endpoint.createdAt),
    updatedAt: toIsoString(endpoint.lastUpdatedAt),
  };
}

/** What GetAgentRuntime answers about a version and UpdateAgentRuntime does not take. */
const READ_ONLY_RUNTIME_KEYS = [
  '$metadata',
  'agentRuntimeArn',
  'agentRuntimeName',
  'agentRuntimeId',
  'agentRuntimeVersion',
  'createdAt',
  'lastUpdatedAt',
  'status',
  'failureReason',
  'workloadIdentityDetails',
  'quarantineStatus',
] as const;

function applyVariableChanges(
  current: Readonly<Record<string, string>>,
  changes: EnvironmentVariableChanges,
): Record<string, string> | undefined {
  const kept = Object.entries(current).filter(([key]) => !changes.remove.includes(key));
  const variables = { ...Object.fromEntries(kept), ...changes.set };
  return Object.keys(variables).length > 0 ? variables : undefined;
}

function toArtifact(source: AgentSourceInput, stored?: AgentRuntimeArtifact): AgentRuntimeArtifact {
  if (source.type === 'CONTAINER') {
    return {
      containerConfiguration: {
        ...stored?.containerConfiguration,
        containerUri: source.containerUri,
      },
    };
  }
  return {
    codeConfiguration: {
      ...stored?.codeConfiguration,
      code: {
        s3: { bucket: source.bucket, prefix: source.key, versionId: source.versionId },
      },
      // The service checks the name, so a runtime that is newer than this SDK can be used too
      runtime: source.runtime as AgentManagedRuntimeType,
      entryPoint: source.entryPoint,
    },
  };
}

type ServerInput = Partial<
  Pick<AgentRuntimeConfigurationInput, 'serverProtocol' | 'serverPort' | 'serverPath'>
>;

/**
 * The parts that the request names, on top of the stored ones. An agent without a protocol uses
 * HTTP, which its port and its path need by name.
 */
function toProtocolConfiguration(
  { serverProtocol, serverPort, serverPath }: ServerInput,
  stored?: ProtocolConfiguration,
): ProtocolConfiguration | undefined {
  if (serverProtocol === undefined && serverPort === undefined && serverPath === undefined) {
    return stored;
  }
  const port = serverPort === undefined ? stored?.port : serverPort;
  const path = serverPath === undefined ? stored?.path : serverPath;
  return {
    ...stored,
    serverProtocol: serverProtocol ?? stored?.serverProtocol ?? 'HTTP',
    port: port ?? undefined,
    path: path ?? undefined,
  };
}

/** Undefined when neither time is set, so a new agent gets the service's defaults. */
function toLifecycleConfiguration(
  input: SessionTimes,
  stored?: LifecycleConfiguration,
): LifecycleConfiguration | undefined {
  const { idleSessionTimeoutSeconds, maxLifetimeSeconds } = input;
  if (idleSessionTimeoutSeconds === undefined && maxLifetimeSeconds === undefined) return stored;
  return {
    ...stored,
    idleRuntimeSessionTimeout: idleSessionTimeoutSeconds ?? stored?.idleRuntimeSessionTimeout,
    maxLifetime: maxLifetimeSeconds ?? stored?.maxLifetime,
  };
}

/**
 * The request for the next version: the current version with the user's changes on top.
 * UpdateAgentRuntime clears what it is not sent, so everything that Playground does not know
 * (allowed headers, hooks, the privilege mode) goes along unchanged.
 */
export function toUpdateRequest(
  id: string,
  current: GetAgentRuntimeCommandOutput,
  input: UpdateAgentRuntimeInput,
): UpdateAgentRuntimeRequest {
  const request: UpdateAgentRuntimeRequest = {
    ...withoutKeys(current, READ_ONLY_RUNTIME_KEYS),
    agentRuntimeId: id,
    agentRuntimeArtifact: current.agentRuntimeArtifact,
    roleArn: input.roleArn ?? current.roleArn,
  };
  if (input.description !== undefined) request.description = input.description || undefined;
  if (input.source) {
    request.agentRuntimeArtifact = toArtifact(input.source, current.agentRuntimeArtifact);
  }
  if (input.network) {
    request.networkConfiguration = toNetworkConfiguration(
      input.network,
      current.networkConfiguration,
    );
  }
  if (input.authorizer) {
    request.authorizerConfiguration = toAuthorizerConfiguration(
      input.authorizer,
      current.authorizerConfiguration,
    );
  }
  request.lifecycleConfiguration = toLifecycleConfiguration(input, current.lifecycleConfiguration);
  request.protocolConfiguration = toProtocolConfiguration(input, current.protocolConfiguration);
  if (input.platformVersion !== undefined) request.platformVersion = input.platformVersion;
  if (input.allowedPorts) request.allowedPorts = toAllowedPorts(input.allowedPorts);
  if (input.fileSystems) {
    request.filesystemConfigurations = toFileSystemConfigurations(
      input.fileSystems,
      current.filesystemConfigurations,
    );
  }
  if (input.capacityProviderArn !== undefined) {
    request.capacityProviderConfiguration = input.capacityProviderArn
      ? { ...current.capacityProviderConfiguration, capacityProviderArn: input.capacityProviderArn }
      : undefined;
  }
  if (input.environmentVariables !== undefined) {
    request.environmentVariables = applyVariableChanges(
      current.environmentVariables ?? {},
      input.environmentVariables,
    );
  }
  return request;
}

/** The request members of CreateAgentRuntime. */
function toConfigurationMembers(input: AgentRuntimeConfigurationInput) {
  const hasVariables = Object.keys(input.environmentVariables).length > 0;
  return {
    description: input.description || undefined,
    agentRuntimeArtifact: toArtifact(input.source),
    roleArn: input.roleArn,
    networkConfiguration: toNetworkConfiguration(input.network),
    platformVersion: input.platformVersion,
    protocolConfiguration: toProtocolConfiguration(input),
    allowedPorts: toAllowedPorts(input.allowedPorts ?? []),
    filesystemConfigurations: toFileSystemConfigurations(input.fileSystems ?? []),
    authorizerConfiguration: toAuthorizerConfiguration(input.authorizer),
    lifecycleConfiguration: toLifecycleConfiguration(input),
    environmentVariables: hasVariables ? input.environmentVariables : undefined,
  };
}

export async function listAgentRuntimes(
  context: AgentCoreContext,
): Promise<AgentRuntimeSummaryDto[]> {
  const runtimes: AgentRuntimeSummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.control().send(new ListAgentRuntimesCommand({ nextToken }));
    runtimes.push(...(response.agentRuntimes ?? []).map(toAgentRuntimeSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return runtimes;
}

/** Every version of one agent, the latest first. */
export async function listAgentRuntimeVersions(
  context: AgentCoreContext,
  id: string,
): Promise<AgentRuntimeSummaryDto[]> {
  const versions: AgentRuntimeSummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .control()
      .send(new ListAgentRuntimeVersionsCommand({ agentRuntimeId: id, nextToken }));
    versions.push(...(response.agentRuntimes ?? []).map(toAgentRuntimeSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return versions.sort((first, second) => Number(second.version) - Number(first.version));
}

/** The latest version, or the given one. */
export async function getAgentRuntime(
  context: AgentCoreContext,
  id: string,
  version?: string,
): Promise<AgentRuntimeDto> {
  const response = await context
    .control()
    .send(new GetAgentRuntimeCommand({ agentRuntimeId: id, agentRuntimeVersion: version }));
  return toAgentRuntimeDto(response);
}

export async function createAgentRuntime(
  context: AgentCoreContext,
  input: CreateAgentRuntimeInput,
): Promise<AgentRuntimeDto> {
  if (input.capacityProviderArn) {
    await assertCapacityProviderExists(context, input.capacityProviderArn);
  }
  const response = await context.control().send(
    new CreateAgentRuntimeCommand({
      agentRuntimeName: input.name,
      tags: tagsOrNone(input.tags),
      ...toConfigurationMembers(input),
      capacityProviderConfiguration: input.capacityProviderArn
        ? { capacityProviderArn: input.capacityProviderArn }
        : undefined,
    }),
  );
  return readBack('The agent was created', () =>
    getAgentRuntime(context, response.agentRuntimeId ?? ''),
  );
}

/** Refuses to replace a setting that was changed since the page loaded it. */
function assertLoadedSettings(
  current: GetAgentRuntimeCommandOutput,
  input: UpdateAgentRuntimeInput,
): void {
  const dto = toAgentRuntimeDto(current);
  const { name, containerUri, code, networkMode, vpc, jwt } = dto;
  const loaded = input.loaded ?? {};
  if (input.source) {
    assertLoadedState(`The source of agent ${name}`, loaded.source, { containerUri, code });
  }
  if (input.network) {
    assertLoadedState(`The network of agent ${name}`, loaded.network, { networkMode, vpc });
  }
  if (input.authorizer) {
    assertLoadedState(`The inbound authorization of agent ${name}`, loaded.jwt, jwt);
  }
  if (input.idleSessionTimeoutSeconds !== undefined || input.maxLifetimeSeconds !== undefined) {
    const { idleSessionTimeoutSeconds, maxLifetimeSeconds } = dto;
    assertLoadedState(`The session times of agent ${name}`, loaded.sessionTimes, {
      idleSessionTimeoutSeconds,
      maxLifetimeSeconds,
    });
  }
  if (input.allowedPorts) {
    assertLoadedState(`The ports of agent ${name}`, loaded.allowedPorts, dto.allowedPorts);
  }
  if (input.fileSystems) {
    assertLoadedState(`The file systems of agent ${name}`, loaded.fileSystems, dto.fileSystems);
  }
  if (input.capacityProviderArn !== undefined) {
    const { capacityProviderArn } = dto;
    const subject = `The capacity provider of agent ${name}`;
    assertLoadedState(subject, loaded.capacityProviderArn, capacityProviderArn);
  }
}

/** A session cannot be idle for longer than it lives. */
export function isIdleWithinLifetime(times: SessionTimes): boolean {
  const { idleSessionTimeoutSeconds: idle, maxLifetimeSeconds: lifetime } = times;
  return idle === undefined || lifetime === undefined || idle <= lifetime;
}

/** The user can change one of the times: it has to fit to the other one as it is stored. */
function assertSessionTimes(
  { lifecycleConfiguration: stored }: GetAgentRuntimeCommandOutput,
  { idleSessionTimeoutSeconds, maxLifetimeSeconds }: SessionTimes,
): void {
  if (idleSessionTimeoutSeconds === undefined && maxLifetimeSeconds === undefined) return;
  const times = {
    idleSessionTimeoutSeconds: idleSessionTimeoutSeconds ?? stored?.idleRuntimeSessionTimeout,
    maxLifetimeSeconds: maxLifetimeSeconds ?? stored?.maxLifetime,
  };
  if (isIdleWithinLifetime(times)) return;
  throw Object.assign(new Error(SESSION_TIMES_MESSAGE), {
    name: 'ValidationException',
    $metadata: { httpStatusCode: HTTP_BAD_REQUEST },
  });
}

/** Creates the next version; the answer is that new version. */
export async function updateAgentRuntime(
  context: AgentCoreContext,
  id: string,
  input: UpdateAgentRuntimeInput,
): Promise<AgentRuntimeDto> {
  const current = await context.control().send(new GetAgentRuntimeCommand({ agentRuntimeId: id }));
  assertLoadedSettings(current, input);
  assertSessionTimes(current, input);
  const storedProvider = current.capacityProviderConfiguration?.capacityProviderArn;
  if (input.capacityProviderArn && input.capacityProviderArn !== storedProvider) {
    await assertCapacityProviderExists(context, input.capacityProviderArn);
  }
  await context.control().send(new UpdateAgentRuntimeCommand(toUpdateRequest(id, current, input)));
  return readBack('The agent was updated', () => getAgentRuntime(context, id));
}

/** Every version; answers 409 while endpoints other than DEFAULT exist. */
export async function deleteAgentRuntime(context: AgentCoreContext, id: string): Promise<void> {
  await context.control().send(new DeleteAgentRuntimeCommand({ agentRuntimeId: id }));
}

export async function listAgentRuntimeEndpoints(
  context: AgentCoreContext,
  id: string,
): Promise<AgentRuntimeEndpointDto[]> {
  const endpoints: AgentRuntimeEndpointDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .control()
      .send(new ListAgentRuntimeEndpointsCommand({ agentRuntimeId: id, nextToken }));
    endpoints.push(...(response.runtimeEndpoints ?? []).map(toAgentRuntimeEndpointDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return endpoints;
}

export async function getAgentRuntimeEndpoint(
  context: AgentCoreContext,
  id: string,
  endpointName: string,
): Promise<AgentRuntimeEndpointDto> {
  const response = await context
    .control()
    .send(new GetAgentRuntimeEndpointCommand({ agentRuntimeId: id, endpointName }));
  return toAgentRuntimeEndpointDto(response);
}

export async function createAgentRuntimeEndpoint(
  context: AgentCoreContext,
  id: string,
  input: CreateEndpointInput,
): Promise<AgentRuntimeEndpointDto> {
  await context.control().send(
    new CreateAgentRuntimeEndpointCommand({
      agentRuntimeId: id,
      name: input.name,
      agentRuntimeVersion: input.version,
      description: input.description || undefined,
    }),
  );
  return getAgentRuntimeEndpoint(context, id, input.name);
}

/** UpdateAgentRuntimeEndpoint keeps the version and the description that it is not sent. */
export async function updateAgentRuntimeEndpoint(
  context: AgentCoreContext,
  id: string,
  endpointName: string,
  input: UpdateEndpointInput,
): Promise<AgentRuntimeEndpointDto> {
  await context.control().send(
    new UpdateAgentRuntimeEndpointCommand({
      agentRuntimeId: id,
      endpointName,
      agentRuntimeVersion: input.version,
      description: input.description,
    }),
  );
  return getAgentRuntimeEndpoint(context, id, endpointName);
}

export async function deleteAgentRuntimeEndpoint(
  context: AgentCoreContext,
  id: string,
  endpointName: string,
): Promise<void> {
  await context
    .control()
    .send(new DeleteAgentRuntimeEndpointCommand({ agentRuntimeId: id, endpointName }));
}
