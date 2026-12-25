import {
  CreateWebFunctionCommand,
  DeleteWebFunctionCommand,
  GetWebAccountSettingsCommand,
  GetWebFunctionCommand,
  ListWebFunctionEndpointsCommand,
  ListWebFunctionRevisionsCommand,
  ListWebFunctionsCommand,
} from '@aws-sdk/client-lambda-web';
import { type RoleChoice, withRole } from '../execution-role/new-role.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  toEndpointSummary,
  toFunctionSummary,
  toRevisionSummary,
  type WebEndpointSummary,
  type WebFunctionDetail,
  type WebFunctionSummary,
  type WebRevisionSummary,
} from './web-mappers.js';

const LOGGING_ACTIONS = ['logs:CreateLogGroup', 'logs:CreateLogStream', 'logs:PutLogEvents'];

/** The code and service settings of a revision. */
export interface RevisionSettings {
  description?: string;
  s3Bucket: string;
  s3Key: string;
  runtime: string;
  timeoutSeconds?: number;
  environment: Record<string, string>;
  networkConnectorArn?: string;
}

export interface FirstEndpointSettings {
  name: string;
  authType: 'ApplicationManaged' | 'IamAuth';
  autoDeploymentMode: 'Disabled' | 'LatestRevision';
}

export interface CreateWebFunctionInput extends RevisionSettings {
  functionName: string;
  executionRole: RoleChoice;
  endpoint: FirstEndpointSettings | null;
  tags: Record<string, string>;
}

export interface WebAccountSettings {
  functionCount: number;
  maxRevisionsPerFunction: number | null;
  maxEndpointsPerFunction: number | null;
  maxTotalRateLimit: number | null;
}

/** The revisionConfig/serviceConfig shape that CreateWebFunction and CreateWebFunctionRevision share. */
export function toRevisionConfig(settings: RevisionSettings, executionRoleArn: string) {
  return {
    description: settings.description,
    buildConfig: {
      codeConfig: { s3Object: { bucket: settings.s3Bucket, key: settings.s3Key } },
      runtimeConfig: { runtime: settings.runtime },
    },
    serviceConfig: {
      executionRoleArn,
      timeoutSeconds: settings.timeoutSeconds,
      environmentVariables: settings.environment,
      egressNetworkConnectorArn: settings.networkConnectorArn,
    },
  };
}

export async function listWebFunctions(context: LambdaContext): Promise<WebFunctionSummary[]> {
  const functions: WebFunctionSummary[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context.lambdaWeb().send(new ListWebFunctionsCommand({ nextToken }));
    functions.push(...(page.functions ?? []).map(toFunctionSummary));
    nextToken = page.nextToken;
  } while (nextToken);
  return functions;
}

export async function listRevisions(
  context: LambdaContext,
  functionName: string,
): Promise<WebRevisionSummary[]> {
  const revisions: WebRevisionSummary[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context
      .lambdaWeb()
      .send(new ListWebFunctionRevisionsCommand({ functionName, nextToken }));
    revisions.push(...(page.revisions ?? []).map(toRevisionSummary));
    nextToken = page.nextToken;
  } while (nextToken);
  // Revision IDs grow with every revision, so the newest sorts first
  return revisions.sort((left, right) => right.revisionId.localeCompare(left.revisionId));
}

async function listEndpoints(
  context: LambdaContext,
  functionName: string,
): Promise<WebEndpointSummary[]> {
  const endpoints: WebEndpointSummary[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context
      .lambdaWeb()
      .send(new ListWebFunctionEndpointsCommand({ functionName, nextToken }));
    endpoints.push(...(page.endpoints ?? []).map(toEndpointSummary));
    nextToken = page.nextToken;
  } while (nextToken);
  return endpoints;
}

export async function getWebFunction(
  context: LambdaContext,
  functionName: string,
): Promise<WebFunctionDetail> {
  // First, so a missing function answers 404 before the lists are read
  const webFunction = await context.lambdaWeb().send(new GetWebFunctionCommand({ functionName }));
  const [revisions, endpoints] = await Promise.all([
    listRevisions(context, functionName),
    listEndpoints(context, functionName),
  ]);
  return { ...toFunctionSummary(webFunction), revisions, endpoints };
}

/** A new role may write the function's logs, which the emulator keeps under /aws/lambda/web/. */
function newExecutionRole(functionName: string) {
  return {
    resourceName: functionName,
    statements: [
      {
        actions: LOGGING_ACTIONS,
        resources: [`arn:aws:logs:*:*:log-group:/aws/lambda/web/${functionName}:*`],
      },
    ],
  };
}

export async function createWebFunction(
  context: LambdaContext,
  input: CreateWebFunctionInput,
): Promise<WebFunctionSummary> {
  return withRole(
    context,
    input.executionRole,
    newExecutionRole(input.functionName),
    async (roleArn) => {
      const created = await context.lambdaWeb().send(
        new CreateWebFunctionCommand({
          functionName: input.functionName,
          revisionConfig: toRevisionConfig(input, roleArn),
          endpointConfig: input.endpoint
            ? {
                endpointName: input.endpoint.name,
                // The emulator serves one Region, so every endpoint is a home Region endpoint
                endpointType: 'HomeRegion',
                authType: input.endpoint.authType,
                autoDeploymentMode: input.endpoint.autoDeploymentMode,
              }
            : undefined,
          tags: input.tags,
        }),
      );
      return toFunctionSummary(created);
    },
  );
}

/** Deletes the function with its endpoints and revisions. */
export async function deleteWebFunction(
  context: LambdaContext,
  functionName: string,
): Promise<void> {
  await context.lambdaWeb().send(new DeleteWebFunctionCommand({ functionName }));
}

export async function getWebAccountSettings(context: LambdaContext): Promise<WebAccountSettings> {
  const { accountQuotas: quotas, accountUsage: usage } = await context
    .lambdaWeb()
    .send(new GetWebAccountSettingsCommand({}));
  return {
    functionCount: usage?.functionCount ?? 0,
    maxRevisionsPerFunction: quotas?.maxRevisionsPerFunction ?? null,
    maxEndpointsPerFunction: quotas?.maxEndpointsPerFunction ?? null,
    maxTotalRateLimit: quotas?.maxTotalRateLimit ?? null,
  };
}
