import { request } from '../../../api/client';
import { AGENTCORE_API_PATH } from '../agentcore-api';
import { DEFAULT_ENDPOINT_NAME } from './runtime-format';
import type {
  AgentAnswer,
  AgentRuntime,
  AgentRuntimeEndpoint,
  AgentRuntimeSummary,
  CreateAgentRuntimeInput,
  CreateEndpointInput,
  InvokeAgentInput,
  UpdateAgentRuntimeInput,
  UpdateEndpointInput,
} from './runtime-types';

const RUNTIMES_PATH = `${AGENTCORE_API_PATH}/agent-runtimes`;

export function runtimeApiPath(id: string): string {
  return `${RUNTIMES_PATH}/${encodeURIComponent(id)}`;
}

export function endpointsApiPath(id: string): string {
  return `${runtimeApiPath(id)}/endpoints`;
}

export function endpointApiPath(id: string, endpointName: string): string {
  return `${endpointsApiPath(id)}/${encodeURIComponent(endpointName)}`;
}

export async function listAgentRuntimes(): Promise<AgentRuntimeSummary[]> {
  return (await request<{ agentRuntimes: AgentRuntimeSummary[] }>(RUNTIMES_PATH)).agentRuntimes;
}

/** The latest version, or the one asked for. */
export async function getAgentRuntime(id: string, version?: string): Promise<AgentRuntime> {
  const query = version ? `?version=${encodeURIComponent(version)}` : '';
  return (await request<{ agentRuntime: AgentRuntime }>(`${runtimeApiPath(id)}${query}`))
    .agentRuntime;
}

/** The latest first. */
export async function listAgentRuntimeVersions(id: string): Promise<AgentRuntimeSummary[]> {
  return (await request<{ versions: AgentRuntimeSummary[] }>(`${runtimeApiPath(id)}/versions`))
    .versions;
}

export async function createAgentRuntime(input: CreateAgentRuntimeInput): Promise<AgentRuntime> {
  const body = await request<{ agentRuntime: AgentRuntime }>(RUNTIMES_PATH, {
    method: 'POST',
    body: input,
  });
  return body.agentRuntime;
}

/** Answers with the new version. */
export async function updateAgentRuntime(
  id: string,
  input: UpdateAgentRuntimeInput,
): Promise<AgentRuntime> {
  const body = await request<{ agentRuntime: AgentRuntime }>(runtimeApiPath(id), {
    method: 'PATCH',
    body: input,
  });
  return body.agentRuntime;
}

export function deleteAgentRuntime(id: string): Promise<void> {
  return request<void>(runtimeApiPath(id), { method: 'DELETE' });
}

export async function listAgentRuntimeEndpoints(id: string): Promise<AgentRuntimeEndpoint[]> {
  return (await request<{ endpoints: AgentRuntimeEndpoint[] }>(endpointsApiPath(id))).endpoints;
}

/** The endpoints that block a delete: every one except DEFAULT. */
export async function listAddedEndpointNames(id: string): Promise<string[]> {
  const endpoints = await listAgentRuntimeEndpoints(id);
  return endpoints
    .map((endpoint) => endpoint.name)
    .filter((name) => name !== DEFAULT_ENDPOINT_NAME);
}

/**
 * The runtime answers 409 while it has endpoints besides DEFAULT; those are deleted first. The
 * emulator removes a deleted endpoint at once, so the runtime can be deleted right after.
 */
export async function deleteAgentRuntimeAndEndpoints(id: string): Promise<void> {
  for (const endpointName of await listAddedEndpointNames(id)) {
    await request<void>(endpointApiPath(id, endpointName), { method: 'DELETE' });
  }
  await deleteAgentRuntime(id);
}

export async function createAgentRuntimeEndpoint(
  id: string,
  input: CreateEndpointInput,
): Promise<AgentRuntimeEndpoint> {
  const body = await request<{ endpoint: AgentRuntimeEndpoint }>(endpointsApiPath(id), {
    method: 'POST',
    body: input,
  });
  return body.endpoint;
}

export async function updateAgentRuntimeEndpoint(
  id: string,
  endpointName: string,
  input: UpdateEndpointInput,
): Promise<AgentRuntimeEndpoint> {
  const body = await request<{ endpoint: AgentRuntimeEndpoint }>(
    endpointApiPath(id, endpointName),
    {
      method: 'PATCH',
      body: input,
    },
  );
  return body.endpoint;
}

export function deleteAgentRuntimeEndpoint(id: string, endpointName: string): Promise<void> {
  return request<void>(endpointApiPath(id, endpointName), { method: 'DELETE' });
}

export async function invokeAgent(
  id: string,
  input: InvokeAgentInput,
  signal: AbortSignal,
): Promise<AgentAnswer> {
  const body = await request<{ answer: AgentAnswer }>(`${runtimeApiPath(id)}/invocations`, {
    method: 'POST',
    body: input,
    signal,
  });
  return body.answer;
}

export function endAgentSession(id: string, sessionId: string, endpoint: string): Promise<void> {
  const query = new URLSearchParams({ endpoint });
  return request<void>(
    `${runtimeApiPath(id)}/sessions/${encodeURIComponent(sessionId)}?${query.toString()}`,
    { method: 'DELETE' },
  );
}
