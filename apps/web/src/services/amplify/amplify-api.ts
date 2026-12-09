import { request } from '../../api/client';
import type { AmplifyApp, AmplifyBranch, CreateAppInput, CreateBranchInput } from './amplify-types';

export function appApiPath(appId: string, suffix = ''): string {
  return `/amplify/apps/${encodeURIComponent(appId)}${suffix}`;
}

export function branchApiPath(appId: string, branchName: string, suffix = ''): string {
  return appApiPath(appId, `/branches/${encodeURIComponent(branchName)}${suffix}`);
}

/** The shared app and branch calls; each area adds its own in <area>/<area>-api.ts. */
export const amplifyApi = {
  listApps: async (): Promise<AmplifyApp[]> =>
    (await request<{ apps: AmplifyApp[] }>('/amplify/apps')).apps,
  /** A manually deployed app with the console's default rewrite rule. */
  createApp: async (input: CreateAppInput): Promise<AmplifyApp> =>
    (await request<{ app: AmplifyApp }>('/amplify/apps', { method: 'POST', body: input })).app,
  getApp: async (appId: string): Promise<AmplifyApp> =>
    (await request<{ app: AmplifyApp }>(appApiPath(appId))).app,
  deleteApp: (appId: string): Promise<void> =>
    request<void>(appApiPath(appId), { method: 'DELETE' }),
  listBranches: async (appId: string): Promise<AmplifyBranch[]> =>
    (await request<{ branches: AmplifyBranch[] }>(appApiPath(appId, '/branches'))).branches,
  getBranch: async (appId: string, branchName: string): Promise<AmplifyBranch> =>
    (await request<{ branch: AmplifyBranch }>(branchApiPath(appId, branchName))).branch,
  createBranch: async (appId: string, input: CreateBranchInput): Promise<AmplifyBranch> =>
    (
      await request<{ branch: AmplifyBranch }>(appApiPath(appId, '/branches'), {
        method: 'POST',
        body: input,
      })
    ).branch,
  deleteBranch: (appId: string, branchName: string): Promise<void> =>
    request<void>(branchApiPath(appId, branchName), { method: 'DELETE' }),
};
