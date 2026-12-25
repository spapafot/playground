import type { BedrockClient } from '@aws-sdk/client-bedrock';
import { BedrockAgentClient } from '@aws-sdk/client-bedrock-agent';
import { BedrockAgentRuntimeClient } from '@aws-sdk/client-bedrock-agent-runtime';
import { BedrockDataAutomationClient } from '@aws-sdk/client-bedrock-data-automation';
import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { IAMClient } from '@aws-sdk/client-iam';
import type { S3Client } from '@aws-sdk/client-s3';
import { S3VectorsClient } from '@aws-sdk/client-s3vectors';
import type { Hono } from 'hono';
import type { ClientFactory } from '../../emulator/client-factory.js';
import { createBedrockClient } from './bedrock-client.js';

/**
 * What every Bedrock area router receives. Each getter returns a client that is rebuilt after
 * an emulator restart, so call it per request instead of keeping the result.
 */
export interface BedrockContext {
  /** Control plane: models, inference profiles, routers, jobs, guardrails, logging. */
  bedrock: () => BedrockClient;
  /** Converse, InvokeModel, CountTokens and ApplyGuardrail. */
  runtime: () => BedrockRuntimeClient;
  /** Knowledge bases, data sources, ingestion jobs and Agents (classic). */
  agent: () => BedrockAgentClient;
  /** Retrieve and RetrieveAndGenerate against a knowledge base. */
  agentRuntime: () => BedrockAgentRuntimeClient;
  /** Data Automation projects and blueprints. */
  dataAutomation: () => BedrockDataAutomationClient;
  /** For the service role pickers and the roles Playground creates for Bedrock. */
  iam: () => IAMClient;
  /** For the S3 location pickers; the factory's shared S3 client (path-style). */
  s3: () => S3Client;
  /** For the vector index of a knowledge base. */
  s3Vectors: () => S3VectorsClient;
  /** For the invocation logging log group picker. */
  logs: () => CloudWatchLogsClient;
}

/** The signature of every routes.ts under bedrock/<area>/; each defines its full paths. */
export type BedrockAreaRoutes = (context: BedrockContext) => Hono;

/**
 * The IAM key differs from the IAM module's "iam" because the client factory refuses a second
 * provider for a key. S3 uses the factory's own path-style client.
 */
export function createBedrockContext(clients: ClientFactory): BedrockContext {
  return {
    bedrock: clients.provider('bedrock', createBedrockClient),
    runtime: clients.provider(
      'bedrock-runtime',
      (baseConfig) => new BedrockRuntimeClient(baseConfig),
    ),
    agent: clients.provider('bedrock-agent', (baseConfig) => new BedrockAgentClient(baseConfig)),
    agentRuntime: clients.provider(
      'bedrock-agent-runtime',
      (baseConfig) => new BedrockAgentRuntimeClient(baseConfig),
    ),
    dataAutomation: clients.provider(
      'bedrock-data-automation',
      (baseConfig) => new BedrockDataAutomationClient(baseConfig),
    ),
    iam: clients.provider('bedrock-iam', (baseConfig) => new IAMClient(baseConfig)),
    s3: clients.s3,
    s3Vectors: clients.provider(
      'bedrock-s3vectors',
      (baseConfig) => new S3VectorsClient(baseConfig),
    ),
    logs: clients.provider('bedrock-logs', (baseConfig) => new CloudWatchLogsClient(baseConfig)),
  };
}
