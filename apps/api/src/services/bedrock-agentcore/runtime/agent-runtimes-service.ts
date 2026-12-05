import {
  type AgentRuntime,
  type AgentRuntimeEndpoint,
  CreateAgentRuntimeCommand,
  CreateAgentRuntimeEndpointCommand,
  DeleteAgentRuntimeCommand,
  DeleteAgentRuntimeEndpointCommand,
  GetAgentRuntimeCommand,
  GetAgentRuntimeEndpointCommand,
  type GetAgentRuntimeEndpointResponse,
  type GetAgentRuntimeResponse,
  ListAgentRuntimeEndpointsCommand,
  ListAgentRuntimesCommand,
  UpdateAgentRuntimeCommand,
  UpdateAgentRuntimeEndpointCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import type { AgentCoreContext } from '../agentcore-context.js';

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

/** One version of an agent runtime (GetAgentRuntime). */
export interface AgentRuntimeDto extends AgentRuntimeSummaryDto {
  createdAt: string | null;
  failureReason: string | null;
  roleArn: string | null;
  /** The ECR image of a container artifact; null for a code artifact. */
  containerUri: string | null;
  networkMode: string | null;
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

/** Everything a version is made of: UpdateAgentRuntime clears what it is not sent. */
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

export interface CreateEndpointInput {
  name: string;
  /** Omitted: the latest version. */
  version?: string;
  description?: string;
}

export interface UpdateEndpointInput {
  version: string;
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
    networkMode: runtime.networkConfiguration?.networkMode ?? null,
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

/** The request members both CreateAgentRuntime and UpdateAgentRuntime take. */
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

/** The latest version, or the given one (ListAgentRuntimeVersions is a stub in the emulator). */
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
  input: AgentRuntimeConfigurationInput,
): Promise<AgentRuntimeDto> {
  await context
    .control()
    .send(new UpdateAgentRuntimeCommand({ agentRuntimeId: id, ...toConfigurationMembers(input) }));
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
      description: input.description || undefined,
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
