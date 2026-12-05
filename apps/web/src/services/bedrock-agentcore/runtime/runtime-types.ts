/** The protocols the SDK offers for an agent server; the emulator accepts each of them. */
export type ServerProtocol = 'HTTP' | 'MCP' | 'A2A' | 'AGUI';

/** VPC is left out: Playground offers no subnets or security groups for agents. */
export type NetworkMode = 'PUBLIC';

export interface AgentRuntimeSummary {
  id: string;
  arn: string;
  name: string;
  /** The latest version, for example "3". */
  version: string;
  description: string | null;
  status: string | null;
  updatedAt: string | null;
}

/** One version of an agent runtime. */
export interface AgentRuntime extends AgentRuntimeSummary {
  createdAt: string | null;
  failureReason: string | null;
  roleArn: string | null;
  containerUri: string | null;
  networkMode: string | null;
  serverProtocol: string | null;
  environmentVariables: Record<string, string>;
  workloadIdentityArn: string | null;
  idleSessionTimeoutSeconds: number | null;
  maxLifetimeSeconds: number | null;
}

export interface AgentRuntimeEndpoint {
  id: string;
  name: string;
  arn: string;
  status: string | null;
  liveVersion: string | null;
  targetVersion: string | null;
  description: string | null;
  failureReason: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

/** Everything a version is made of; an update sends the whole set again. */
export interface AgentRuntimeConfigurationInput {
  description?: string;
  containerUri: string;
  roleArn: string;
  networkMode: NetworkMode;
  serverProtocol: ServerProtocol;
  environmentVariables: Record<string, string>;
}

export interface CreateAgentRuntimeInput extends AgentRuntimeConfigurationInput {
  name: string;
}

export interface CreateEndpointInput {
  name: string;
  version: string;
  description?: string;
}

export interface UpdateEndpointInput {
  version: string;
  description?: string;
}
