import type { AuthorizerInput, JwtAuthorizer } from '../components/jwt-authorizer';

/** What the API's tools routes answer (apps/api/src/services/bedrock-agentcore/tools). */

export interface BrowserSummary {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  status: string | null;
  builtIn: boolean;
  createdAt: string | null;
  lastUpdatedAt: string | null;
}

export interface BrowserRecording {
  enabled: boolean;
  bucket: string | null;
  prefix: string | null;
}

export interface Browser extends BrowserSummary {
  networkMode: string | null;
  executionRoleArn: string | null;
  recording: BrowserRecording | null;
}

export interface BrowserProfile {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  status: string | null;
  createdAt: string | null;
  lastUpdatedAt: string | null;
}

export interface CodeInterpreter {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  status: string | null;
  builtIn: boolean;
  networkMode: string | null;
  executionRoleArn: string | null;
  createdAt: string | null;
  lastUpdatedAt: string | null;
}

export interface CreateBrowserInput {
  name: string;
  description?: string;
  executionRoleArn?: string;
  recordingS3Uri?: string;
  tags: Record<string, string>;
}

export interface CreateBrowserProfileInput {
  name: string;
  description?: string;
  tags: Record<string, string>;
}

/** What a form can choose. A gateway can also have another type, which its edit form keeps. */
export interface GatewaySummary {
  id: string;
  name: string;
  description: string | null;
  status: string | null;
  authorizerType: string | null;
  protocolType: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface Gateway extends GatewaySummary {
  arn: string;
  url: string | null;
  statusReasons: string[];
  roleArn: string | null;
  jwt: JwtAuthorizer | null;
  policyEngine: GatewayPolicyEngine | null;
}

/** The policy engine of a gateway, and whether its decisions count or are only logged. */
export interface GatewayPolicyEngine {
  arn: string;
  mode: 'ENFORCE' | 'LOG_ONLY';
}

export interface CreateGatewayInput {
  name: string;
  description?: string;
  roleArn: string;
  authorizer: AuthorizerInput;
  tags: Record<string, string>;
}

/** Only what the user changed; the gateway keeps everything else. */
export interface UpdateGatewayInput {
  /** Empty removes the description. */
  description?: string;
  roleArn?: string;
  authorizer?: AuthorizerInput;
  /** Null takes the policy engine away. */
  policyEngine?: GatewayPolicyEngine | null;
  /** The changed parts that are saved as a whole, as the form was opened with them. */
  loaded?: Partial<Pick<Gateway, 'authorizerType' | 'jwt' | 'policyEngine'>>;
}

export type TargetType = 'LAMBDA' | 'OPEN_API_SCHEMA' | 'MCP_SERVER';

export interface TargetSummary {
  id: string;
  name: string;
  description: string | null;
  status: string | null;
  targetType: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  lastSynchronizedAt: string | null;
}

export interface TargetConfiguration {
  type: string;
  lambdaArn: string | null;
  toolSchema: unknown[] | null;
  openApiSchema: string | null;
  endpoint: string | null;
}

export interface OutboundAuth {
  type: string;
  /** The AWS service that requests are signed for, when the gateway's role signs them. */
  iamService: string | null;
  providerArn: string | null;
  scopes: string[];
  grantType: string | null;
  location: string | null;
  parameterName: string | null;
  prefix: string | null;
}

export interface Target extends TargetSummary {
  gatewayArn: string;
  statusReasons: string[];
  configuration: TargetConfiguration;
  outboundAuth: OutboundAuth[];
}

export type TargetConfigurationInput =
  | { type: 'LAMBDA'; lambdaArn: string; toolSchema: unknown[] }
  | { type: 'OPEN_API_SCHEMA'; schema: string }
  | { type: 'MCP_SERVER'; endpoint: string };

export type TargetConfigurationChanges =
  | { type: 'LAMBDA'; lambdaArn?: string; toolSchema?: unknown[] }
  | { type: 'OPEN_API_SCHEMA'; schema: string }
  | { type: 'MCP_SERVER'; endpoint: string };

export type OutboundAuthType = 'GATEWAY_IAM_ROLE' | 'NONE' | 'OAUTH' | 'API_KEY';

export type OutboundAuthInput =
  | { type: 'GATEWAY_IAM_ROLE' }
  | { type: 'NONE' }
  | { type: 'OAUTH'; providerArn: string; scopes: string[] }
  | {
      type: 'API_KEY';
      providerArn: string;
      location: ApiKeyLocation;
      parameterName?: string;
      prefix?: string;
    };

export type ApiKeyLocation = 'HEADER' | 'QUERY_PARAMETER';

export interface CreateTargetInput {
  name: string;
  description?: string;
  configuration: TargetConfigurationInput;
  outboundAuth: OutboundAuthInput;
}

/** Only what the user changed. */
export interface UpdateTargetInput {
  name?: string;
  /** Empty removes the description. */
  description?: string;
  configuration?: TargetConfigurationChanges;
  outboundAuth?: OutboundAuthInput;
  /** What the form was opened with. A save is refused when one of the two changed since. */
  loaded?: Pick<Target, 'configuration' | 'outboundAuth'>;
}

export interface BundleComponent {
  id: string;
  configuration: unknown;
}

export interface BundleLineage {
  branchName: string | null;
  commitMessage: string | null;
  parentVersionIds: string[];
  createdByName: string | null;
  createdByArn: string | null;
}

export interface ConfigurationBundleSummary {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  createdAt: string | null;
}

export interface ConfigurationBundle extends ConfigurationBundleSummary {
  versionId: string | null;
  components: BundleComponent[];
  updatedAt: string | null;
  lineage: BundleLineage;
}

export interface BundleVersionSummary {
  versionId: string;
  versionCreatedAt: string | null;
  lineage: BundleLineage;
}

export interface ConfigurationBundleVersion extends BundleVersionSummary {
  bundleId: string;
  components: BundleComponent[];
}

export interface BundleComponentChanges {
  /** New components, and components with another configuration. */
  set: { id: string; configuration: Record<string, unknown> }[];
  remove: string[];
}

/** Only what the user changed. */
export interface UpdateConfigurationBundleInput {
  name?: string;
  description?: string;
  commitMessage: string;
  components?: BundleComponentChanges;
  /** The version that the page was opened with. Every change makes a new one. */
  loaded: { versionId: string | null };
}

export interface CreateConfigurationBundleInput {
  name: string;
  description?: string;
  commitMessage?: string;
  components: { id: string; configuration: Record<string, unknown> }[];
  tags: Record<string, string>;
}
