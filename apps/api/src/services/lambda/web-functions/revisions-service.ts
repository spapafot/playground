import {
  CreateWebFunctionRevisionCommand,
  DeleteWebFunctionRevisionCommand,
  GetWebFunctionRevisionCommand,
} from '@aws-sdk/client-lambda-web';
import type { LambdaContext } from '../lambda-context.js';
import { toRevisionConfig, type RevisionSettings } from './web-functions-service.js';
import {
  toRevisionDetail,
  toRevisionSummary,
  type WebRevisionDetail,
  type WebRevisionSummary,
} from './web-mappers.js';

export interface CreateRevisionInput extends RevisionSettings {
  executionRoleArn: string;
}

export async function getWebRevision(
  context: LambdaContext,
  functionName: string,
  revisionId: string,
): Promise<WebRevisionDetail> {
  const revision = await context
    .lambdaWeb()
    .send(new GetWebFunctionRevisionCommand({ functionName, revisionId }));
  return toRevisionDetail(revision);
}

/** Endpoints with automatic deployment start serving the new revision once it is active. */
export async function createWebRevision(
  context: LambdaContext,
  functionName: string,
  input: CreateRevisionInput,
): Promise<WebRevisionSummary> {
  const revision = await context.lambdaWeb().send(
    new CreateWebFunctionRevisionCommand({
      functionName,
      ...toRevisionConfig(input, input.executionRoleArn),
    }),
  );
  return toRevisionSummary(revision);
}

/** The emulator answers 409 while an endpoint still sends traffic to the revision. */
export async function deleteWebRevision(
  context: LambdaContext,
  functionName: string,
  revisionId: string,
): Promise<void> {
  await context
    .lambdaWeb()
    .send(new DeleteWebFunctionRevisionCommand({ functionName, revisionId }));
}
