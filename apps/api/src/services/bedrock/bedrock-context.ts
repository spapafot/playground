import type { BedrockClient } from '@aws-sdk/client-bedrock';
import type { BedrockAgentClient } from '@aws-sdk/client-bedrock-agent';
import type { BedrockAgentRuntimeClient } from '@aws-sdk/client-bedrock-agent-runtime';
import type { BedrockDataAutomationClient } from '@aws-sdk/client-bedrock-data-automation';
import type { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import type { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import type { IAMClient } from '@aws-sdk/client-iam';
import type { S3Client } from '@aws-sdk/client-s3';
import type { Hono } from 'hono';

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
  /** For the invocation logging log group picker. */
  logs: () => CloudWatchLogsClient;
}

/** The signature of every routes.ts under bedrock/<area>/; each defines its full paths. */
export type BedrockAreaRoutes = (context: BedrockContext) => Hono;
