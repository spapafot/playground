import type { BedrockAgentCoreClient } from '@aws-sdk/client-bedrock-agentcore';
import type { BedrockAgentCoreControlClient } from '@aws-sdk/client-bedrock-agentcore-control';
import type { ECRClient } from '@aws-sdk/client-ecr';
import type { IAMClient } from '@aws-sdk/client-iam';
import type { S3Client } from '@aws-sdk/client-s3';
import type { SecretsManagerClient } from '@aws-sdk/client-secrets-manager';
import type { Hono } from 'hono';

/**
 * What every AgentCore area router receives. Each getter returns a client that is rebuilt after
 * an emulator restart, so call it per request instead of keeping the result.
 */
export interface AgentCoreContext {
  /** Control plane: runtimes, browsers, code interpreters, gateways, identities, memories. */
  control: () => BedrockAgentCoreControlClient;
  /** Data plane: memory events, browser sessions, batch evaluations. */
  data: () => BedrockAgentCoreClient;
  /** For the service role pickers and the roles Playground creates for AgentCore. */
  iam: () => IAMClient;
  /** For the container image picker of agent runtimes. */
  ecr: () => ECRClient;
  /** For the S3 location pickers; the factory's shared S3 client (path-style). */
  s3: () => S3Client;
  /** For the version of the secret that holds an API key, never for its value. */
  secrets: () => SecretsManagerClient;
}

/** The signature of every routes.ts under bedrock-agentcore/<area>/. */
export type AgentCoreAreaRoutes = (context: AgentCoreContext) => Hono;
