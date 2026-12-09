import { request } from '../../../api/client';
import type { AmplifyApp, AmplifyBranch } from '../amplify-types';
import type { JobSummary } from '../deployments/deployments-types';

/** The API's create DTOs (apps/api/src/services/amplify/create/create-service.ts). */
export interface ManualAppInput {
  appName: string;
  branchName: string;
}

export interface GitAppInput {
  appName: string;
  /** An https:// URL; the emulator never clones it. */
  repository: string;
  branchName: string;
  /** Becomes the AMPLIFY_MONOREPO_APP_ROOT environment variable. */
  monorepoRoot?: string;
  buildSpec?: string;
  environmentVariables?: Record<string, string>;
  iamServiceRoleArn?: string;
  enableAutoBuild?: boolean;
}

export interface ManualAppResult {
  app: AmplifyApp;
  branch: AmplifyBranch;
}

export interface GitAppResult extends ManualAppResult {
  /** The first build, which the emulator fails: it has no build environment. */
  job: JobSummary;
}

/** The API deletes the app again when a later step (the branch, the first job) fails. */
export const createApi = {
  createManualApp: (input: ManualAppInput): Promise<ManualAppResult> =>
    request<ManualAppResult>('/amplify/create/manual', { method: 'POST', body: input }),

  createGitApp: (input: GitAppInput): Promise<GitAppResult> =>
    request<GitAppResult>('/amplify/create/git', { method: 'POST', body: input }),
};
