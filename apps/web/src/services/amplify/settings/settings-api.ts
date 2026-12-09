import { request } from '../../../api/client';
import { appApiPath, branchApiPath } from '../amplify-api';
import type { AmplifyApp, AmplifyBranch, BranchStage } from '../amplify-types';

export interface GeneralSettingsInput {
  name?: string;
  description?: string;
  /** Null removes the service role. */
  iamServiceRoleArn?: string | null;
  /** Git apps only. */
  repository?: string;
}

export interface BranchSettingsInput {
  description?: string;
  stage?: BranchStage;
  framework?: string;
  enableAutoBuild?: boolean;
  enableSkewProtection?: boolean;
  enablePerformanceMode?: boolean;
  /** "URL Prefix": names the branch's site, unique within the app. */
  displayName?: string;
}

export interface RoleOption {
  roleName: string;
  arn: string;
}

/** The App settings area's calls, and the IAM roles for the service role page. */
export const settingsApi = {
  updateApp: async (appId: string, input: GeneralSettingsInput): Promise<AmplifyApp> =>
    (await request<{ app: AmplifyApp }>(appApiPath(appId), { method: 'PATCH', body: input })).app,
  updateBranch: async (
    appId: string,
    branchName: string,
    input: BranchSettingsInput,
  ): Promise<AmplifyBranch> =>
    (
      await request<{ branch: AmplifyBranch }>(branchApiPath(appId, branchName), {
        method: 'PATCH',
        body: input,
      })
    ).branch,
  listRoles: async (): Promise<RoleOption[]> =>
    (await request<{ roles: RoleOption[] }>('/iam/roles')).roles.map((role) => ({
      roleName: role.roleName,
      arn: role.arn,
    })),
};
