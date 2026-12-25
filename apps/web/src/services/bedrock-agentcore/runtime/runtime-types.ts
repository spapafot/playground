/** The protocols the SDK offers for an agent server; the emulator accepts each of them. */
export type ServerProtocol = 'HTTP' | 'MCP' | 'A2A' | 'AGUI';

/** Playground offers no subnets or security groups for agents, so a form only keeps VPC. */
export type NetworkMode = 'PUBLIC' | 'VPC';

/** The zip archive of an agent that runs code instead of a container image. */
export interface CodeArtifact {
  bucket: string;
  key: string;
  versionId: string | null;
  /** For example "PYTHON_3_13". */
  runtime: string;
  entryPoint: string[];
}

export interface RuntimeVpc {
  subnetIds: string[];
  securityGroupIds: string[];
}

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
  /** Null for an agent that runs code, which `code` describes. */
  containerUri: string | null;
  code: CodeArtifact | null;
  networkMode: string | null;
  /** Set in network mode VPC. */
  vpc: RuntimeVpc | null;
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

/** What a new agent is made of. */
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
  version: string;
  description?: string;
}

/** Only what the user changed; a field that is left out keeps its value. */
export interface UpdateEndpointInput {
  version?: string;
  description?: string;
}
