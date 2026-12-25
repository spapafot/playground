import {
  CreateWebFunctionRevisionCommand,
  DeleteWebFunctionRevisionCommand,
  GetWebFunctionRevisionCommand,
  type GetWebFunctionRevisionResponse,
} from '@aws-sdk/client-lambda-web';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { LambdaContext } from '../lambda-context.js';
import { listRevisions, toRevisionConfig, type RevisionSettings } from './web-functions-service.js';
import {
  toRevisionDetail,
  toRevisionSummary,
  type WebRevisionDetail,
  type WebRevisionSummary,
} from './web-mappers.js';

export interface CreateRevisionInput extends RevisionSettings {
  executionRoleArn: string;
  /** The latest revision when the form opened, null for a function without one. */
  loaded?: { latestRevisionId: string | null };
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

async function readLatestRevision(
  context: LambdaContext,
  functionName: string,
): Promise<GetWebFunctionRevisionResponse | undefined> {
  const [latest] = await listRevisions(context, functionName);
  if (!latest) return undefined;
  return context
    .lambdaWeb()
    .send(new GetWebFunctionRevisionCommand({ functionName, revisionId: latest.revisionId }));
}

/**
 * The new revision starts from the latest one, so it keeps the settings that the form doesn't have:
 * the KMS key, the logging and the concurrency of an environment. Endpoints with automatic
 * deployment start serving it once it is active.
 */
export async function createWebRevision(
  context: LambdaContext,
  functionName: string,
  input: CreateRevisionInput,
): Promise<WebRevisionSummary> {
  const latest = await readLatestRevision(context, functionName);
  assertLoadedState(`The latest revision of ${functionName}`, input.loaded, {
    latestRevisionId: latest?.revisionId ?? null,
  });
  const config = toRevisionConfig(input, input.executionRoleArn);
  const revision = await context.lambdaWeb().send(
    new CreateWebFunctionRevisionCommand({
      functionName,
      ...config,
      kmsKeyArn: latest?.kmsKeyArn,
      serviceConfig: { ...latest?.serviceConfig, ...config.serviceConfig },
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
