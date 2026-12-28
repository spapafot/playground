import type { AuthorizerInput, JwtAuthorizer } from '../components/jwt-authorizer';
import type { NetworkInput, NetworkSettings } from '../components/network-values';

/** The protocols the SDK offers for an agent server; the emulator accepts each of them. */
export type ServerProtocol = 'HTTP' | 'MCP' | 'A2A' | 'AGUI';

/** The zip archive of an agent that runs code instead of a container image. */
export interface CodeArtifact {
  bucket: string;
  key: string;
  versionId: string | null;
  /** For example "PYTHON_3_13". */
  runtime: string;
  entryPoint: string[];
}

/** A single port has the same start and end. */
export interface PortRange {
  from: number;
  to: number;
}

export type FileSystemType =
  'SESSION_STORAGE' | 'S3_BUCKET' | 'S3_FILES' | 'EFS' | 'CAPACITY_PROVIDER_VOLUME';

export interface FileSystem {
  type: FileSystemType;
  /** For example "/mnt/data". */
  mountPath: string;
  /** The bucket, the ARN of the access point or the volume. Null for session storage. */
  source: string | null;
  /** Of an S3 bucket. */
  prefix: string | null;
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
export interface AgentRuntime extends AgentRuntimeSummary, NetworkSettings {
  createdAt: string | null;
  failureReason: string | null;
  roleArn: string | null;
  /** Null for an agent that runs code, which `code` describes. */
  containerUri: string | null;
  code: CodeArtifact | null;
  platformVersion: string | null;
  serverProtocol: string | null;
  /** Null for the default of the protocol, as is the path. */
  serverPort: number | null;
  serverPath: string | null;
  /** The ports that the URL of a session reaches. Empty without remote access. */
  allowedPorts: PortRange[];
  fileSystems: FileSystem[];
  /** Null when callers sign with AWS credentials. */
  jwt: JwtAuthorizer | null;
  environmentVariables: Record<string, string>;
  workloadIdentityArn: string | null;
  idleSessionTimeoutSeconds: number | null;
  maxLifetimeSeconds: number | null;
  capacityProviderArn: string | null;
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

/** What a new agent is made of. */
export interface AgentRuntimeConfigurationInput {
  description?: string;
  source: AgentSourceInput;
  roleArn: string;
  network: NetworkInput;
  platformVersion: string;
  serverProtocol: ServerProtocol;
  /** Null for the default of the protocol, as is the path. */
  serverPort: number | null;
  serverPath: string | null;
  allowedPorts: PortRange[];
  fileSystems: FileSystem[];
  authorizer: AuthorizerInput;
  environmentVariables: Record<string, string>;
  idleSessionTimeoutSeconds: number;
  maxLifetimeSeconds: number;
}

export interface CreateAgentRuntimeInput extends AgentRuntimeConfigurationInput {
  name: string;
  capacityProviderArn?: string;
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
  /** Null takes the agent off its capacity provider. */
  capacityProviderArn?: string | null;
  /** The settings that are saved as a whole, as the form was opened with them. */
  loaded?: {
    source?: Pick<AgentRuntime, 'containerUri' | 'code'>;
    network?: NetworkSettings;
    jwt?: JwtAuthorizer | null;
    allowedPorts?: PortRange[];
    fileSystems?: FileSystem[];
    sessionTimes?: Pick<AgentRuntime, 'idleSessionTimeoutSeconds' | 'maxLifetimeSeconds'>;
    capacityProviderArn?: string | null;
  };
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

export interface InvokeAgentInput {
  endpoint: string;
  sessionId: string;
  /** The JSON text that the agent's code receives. */
  payload: string;
}

export interface AgentAnswer {
  sessionId: string;
  contentType: string | null;
  sizeInBytes: number;
  /** Null for an answer that is no text, such as an image. */
  text: string | null;
}
