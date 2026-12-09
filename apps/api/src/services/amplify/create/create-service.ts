import { CreateAppCommand, StartJobCommand } from '@aws-sdk/client-amplify';
import type { AmplifyContext } from '../amplify-context.js';
import { toAppDto, type AppDto, type BranchDto } from '../amplify-mappers.js';
import { createApp, createBranch, deleteApp, DEFAULT_REWRITE_RULE } from '../amplify-service.js';
import { toJobSummaryDto, type JobSummaryDto } from '../deployments/job-mappers.js';

/** The variable the console sets for "My app is a monorepo"; the build runs in this folder. */
export const MONOREPO_ROOT_VARIABLE = 'AMPLIFY_MONOREPO_APP_ROOT';

export interface ManualAppInput {
  appName: string;
  branchName: string;
}

export interface GitAppInput {
  appName: string;
  repository: string;
  branchName: string;
  monorepoRoot?: string;
  buildSpec?: string;
  environmentVariables?: Record<string, string>;
  iamServiceRoleArn?: string;
  enableAutoBuild?: boolean;
}

/** POST /create/manual answers this; the page then deploys to the branch. */
export interface ManualAppDto {
  app: AppDto;
  branch: BranchDto;
}

/** POST /create/git answers this; the job is the branch's first build. */
export interface GitAppDto extends ManualAppDto {
  job: JobSummaryDto;
}

async function deleteAppAfterFailure(context: AmplifyContext, appId: string): Promise<void> {
  try {
    await deleteApp(context, appId);
  } catch {
    // The caller rethrows the error that failed the create, which says more than this one
  }
}

/** Runs the steps after CreateApp and deletes the app if one fails, so nothing is left behind. */
async function withAppRollback<Result>(
  context: AmplifyContext,
  appId: string,
  steps: () => Promise<Result>,
): Promise<Result> {
  try {
    return await steps();
  } catch (error) {
    await deleteAppAfterFailure(context, appId);
    throw error;
  }
}

/** "Deploy without Git": the app (with the console's default rewrite rule) and its branch. */
export async function createManualApp(
  context: AmplifyContext,
  input: ManualAppInput,
): Promise<ManualAppDto> {
  const app = await createApp(context, { name: input.appName });
  return withAppRollback(context, app.appId, async () => ({
    app,
    branch: await createBranch(context, app.appId, { branchName: input.branchName }),
  }));
}

function gitEnvironmentVariables(input: GitAppInput): Record<string, string> | undefined {
  const variables = { ...input.environmentVariables };
  if (input.monorepoRoot) variables[MONOREPO_ROOT_VARIABLE] = input.monorepoRoot;
  return Object.keys(variables).length > 0 ? variables : undefined;
}

/**
 * A repository app, its branch and the first build. The emulator takes any repository without
 * an access token; the build then fails because the emulator has no build environment.
 */
export async function createGitApp(
  context: AmplifyContext,
  input: GitAppInput,
): Promise<GitAppDto> {
  const { app } = await context.amplify().send(
    new CreateAppCommand({
      name: input.appName,
      repository: input.repository,
      platform: 'WEB',
      buildSpec: input.buildSpec,
      environmentVariables: gitEnvironmentVariables(input),
      iamServiceRoleArn: input.iamServiceRoleArn,
      enableBranchAutoBuild: input.enableAutoBuild,
      customRules: [DEFAULT_REWRITE_RULE],
    }),
  );
  const appId = app?.appId;
  if (!appId) throw new Error(`CreateApp returned no app for ${input.appName}.`);
  return withAppRollback(context, appId, async () => {
    const branch = await createBranch(context, appId, {
      branchName: input.branchName,
      enableAutoBuild: input.enableAutoBuild,
    });
    const { jobSummary } = await context
      .amplify()
      .send(new StartJobCommand({ appId, branchName: input.branchName, jobType: 'RELEASE' }));
    return { app: toAppDto(app), branch, job: toJobSummaryDto(jobSummary ?? {}) };
  });
}
