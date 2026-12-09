import {
  CreateAppCommand,
  CreateBranchCommand,
  DeleteAppCommand,
  DeleteBranchCommand,
  GetAppCommand,
  GetBranchCommand,
  ListAppsCommand,
  ListBranchesCommand,
  type App,
  type Branch,
  type Stage,
} from '@aws-sdk/client-amplify';
import type { AmplifyContext } from './amplify-context.js';
import { toAppDto, toBranchDto, type AppDto, type BranchDto } from './amplify-mappers.js';

const APPS_PAGE_SIZE = 100;
const BRANCHES_PAGE_SIZE = 50;
/**
 * The rule the console adds to every new app: a path with no file serves index.html, so
 * single-page apps route on the client.
 */
export const DEFAULT_REWRITE_RULE = { source: '/<*>', target: '/index.html', status: '404-200' };

export interface CreateAppInput {
  name: string;
  description?: string;
}

export interface CreateBranchInput {
  branchName: string;
  description?: string;
  stage?: Stage;
  framework?: string;
  enableAutoBuild?: boolean;
}

export async function listApps(context: AmplifyContext): Promise<AppDto[]> {
  const apps: App[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context
      .amplify()
      .send(new ListAppsCommand({ maxResults: APPS_PAGE_SIZE, nextToken }));
    apps.push(...(page.apps ?? []));
    nextToken = page.nextToken;
  } while (nextToken);
  return apps.map(toAppDto);
}

export async function createApp(context: AmplifyContext, input: CreateAppInput): Promise<AppDto> {
  const { app } = await context
    .amplify()
    .send(new CreateAppCommand({ ...input, customRules: [DEFAULT_REWRITE_RULE] }));
  return toAppDto(app ?? {});
}

export async function countApps(context: AmplifyContext): Promise<number> {
  return (await listApps(context)).length;
}

export async function getApp(context: AmplifyContext, appId: string): Promise<AppDto> {
  const { app } = await context.amplify().send(new GetAppCommand({ appId }));
  return toAppDto(app ?? {});
}

export async function deleteApp(context: AmplifyContext, appId: string): Promise<void> {
  await context.amplify().send(new DeleteAppCommand({ appId }));
}

export async function listBranches(context: AmplifyContext, appId: string): Promise<BranchDto[]> {
  const branches: Branch[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context
      .amplify()
      .send(new ListBranchesCommand({ appId, maxResults: BRANCHES_PAGE_SIZE, nextToken }));
    branches.push(...(page.branches ?? []));
    nextToken = page.nextToken;
  } while (nextToken);
  return branches.map((branch) => toBranchDto(branch, appId, context.apiPort));
}

export async function getBranch(
  context: AmplifyContext,
  appId: string,
  branchName: string,
): Promise<BranchDto> {
  const { branch } = await context.amplify().send(new GetBranchCommand({ appId, branchName }));
  return toBranchDto(branch ?? {}, appId, context.apiPort);
}

export async function createBranch(
  context: AmplifyContext,
  appId: string,
  input: CreateBranchInput,
): Promise<BranchDto> {
  const { branch } = await context.amplify().send(new CreateBranchCommand({ appId, ...input }));
  return toBranchDto(branch ?? {}, appId, context.apiPort);
}

export async function deleteBranch(
  context: AmplifyContext,
  appId: string,
  branchName: string,
): Promise<void> {
  await context.amplify().send(new DeleteBranchCommand({ appId, branchName }));
}
