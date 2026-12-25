import {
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
  ListAgentRuntimeEndpointsCommand,
  ListAgentRuntimesCommand,
  ListAgentRuntimeVersionsCommand,
  type NetworkConfiguration,
  UpdateAgentRuntimeCommand,
  UpdateAgentRuntimeEndpointCommand,
  type UpdateAgentRuntimeRequest,
} from '@aws-sdk/client-bedrock-agentcore-control';
import type { AgentCoreContext } from '../agentcore-context.js';
import { withoutKeys } from '../shared/without-keys.js';

/** The protocols the SDK offers; the emulator accepts each of them. */
export const SERVER_PROTOCOLS = ['HTTP', 'MCP', 'A2A', 'AGUI'] as const;
export type ServerProtocolName = (typeof SERVER_PROTOCOLS)[number];

/** VPC needs subnets and security groups that Playground does not offer for agents. */
export const NETWORK_MODES = ['PUBLIC'] as const;
export type NetworkModeName = (typeof NETWORK_MODES)[number];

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

export interface RuntimeVpcDto {
  subnetIds: string[];
  securityGroupIds: string[];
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
  vpc: RuntimeVpcDto | null;
  serverProtocol: string | null;
  environmentVariables: Record<string, string>;
  workloadIdentityArn: string | null;
  idleSessionTimeoutSeconds: number | null;
  maxLifetimeSeconds: number | null;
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

/** What a new agent is made of. */
export interface AgentRuntimeConfigurationInput {
  description?: string;
  containerUri: string;
  roleArn: string;
  networkMode: NetworkModeName;
  serverProtocol: ServerProtocolName;
  environmentVariables: Record<string, string>;
}

export interface CreateAgentRuntimeInput extends AgentRuntimeConfigurationInput {
  name: string;
}

/** What the user changed in the environment variables; every other variable stays. */
export interface EnvironmentVariableChanges {
  set: Record<string, string>;
  remove: string[];
}

/** Only what the user changed; the new version keeps everything else of the current one. */
export interface UpdateAgentRuntimeInput extends Partial<
  Omit<AgentRuntimeConfigurationInput, 'environmentVariables'>
> {
  environmentVariables?: EnvironmentVariableChanges;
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

function toRuntimeVpcDto(network: NetworkConfiguration | undefined): RuntimeVpcDto | null {
  const vpc = network?.networkModeConfig;
  if (!vpc) return null;
  return { subnetIds: vpc.subnets ?? [], securityGroupIds: vpc.securityGroups ?? [] };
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
    vpc: toRuntimeVpcDto(runtime.networkConfiguration),
    serverProtocol: runtime.protocolConfiguration?.serverProtocol ?? null,
    environmentVariables: { ...(runtime.environmentVariables ?? {}) },
    workloadIdentityArn: runtime.workloadIdentityDetails?.workloadIdentityArn ?? null,
    idleSessionTimeoutSeconds: runtime.lifecycleConfiguration?.idleRuntimeSessionTimeout ?? null,
    maxLifetimeSeconds: runtime.lifecycleConfiguration?.maxLifetime ?? null,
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

/**
 * The request for the next version: the current version with the user's changes on top.
 * UpdateAgentRuntime clears what it is not sent, so everything that Playground does not know (an
 * authorizer, allowed headers, file systems) goes along unchanged.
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
  if (input.containerUri !== undefined) {
    request.agentRuntimeArtifact = {
      containerConfiguration: {
        ...current.agentRuntimeArtifact?.containerConfiguration,
        containerUri: input.containerUri,
      },
    };
  }
  if (input.networkMode !== undefined) {
    request.networkConfiguration = { networkMode: input.networkMode };
  }
  if (input.serverProtocol !== undefined) {
    request.protocolConfiguration = {
      ...current.protocolConfiguration,
      serverProtocol: input.serverProtocol,
    };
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
    agentRuntimeArtifact: { containerConfiguration: { containerUri: input.containerUri } },
    roleArn: input.roleArn,
    networkConfiguration: { networkMode: input.networkMode },
    protocolConfiguration: { serverProtocol: input.serverProtocol },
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
  const response = await context.control().send(
    new CreateAgentRuntimeCommand({
      agentRuntimeName: input.name,
      ...toConfigurationMembers(input),
    }),
  );
  return getAgentRuntime(context, response.agentRuntimeId ?? '');
}

/** Creates the next version; the answer is that new version. */
export async function updateAgentRuntime(
  context: AgentCoreContext,
  id: string,
  input: UpdateAgentRuntimeInput,
): Promise<AgentRuntimeDto> {
  const current = await context.control().send(new GetAgentRuntimeCommand({ agentRuntimeId: id }));
  await context.control().send(new UpdateAgentRuntimeCommand(toUpdateRequest(id, current, input)));
  return getAgentRuntime(context, id);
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
