import type { AmplifyApp, AmplifyBranch } from '../amplify-types';
import type { Job, JobSummary } from './deployments-types';

/** Test data for the All apps, Create, Overview and Deployments page tests. */
export const APP_ID = 'd1abc';

export function makeApp(overrides: Partial<AmplifyApp> = {}): AmplifyApp {
  return {
    appId: APP_ID,
    appArn: `arn:aws:amplify:us-east-1:000000000000:apps/${APP_ID}`,
    name: 'my-site',
    description: null,
    repository: null,
    platform: 'WEB',
    createTime: '2026-12-09T10:00:00.000Z',
    updateTime: '2026-12-09T10:00:00.000Z',
    defaultDomain: '127.0.0.1:9297',
    iamServiceRoleArn: null,
    computeRoleArn: null,
    environmentVariables: {},
    enableBranchAutoBuild: false,
    enableBranchAutoDeletion: false,
    enableAutoBranchCreation: false,
    enableBasicAuth: false,
    customRules: [],
    customHeaders: null,
    buildSpec: null,
    cacheConfigType: 'AMPLIFY_MANAGED_NO_COOKIES',
    productionBranch: null,
    wafConfiguration: null,
    jobComputeType: null,
    tags: {},
    ...overrides,
  };
}

export function makeBranch(overrides: Partial<AmplifyBranch> = {}): AmplifyBranch {
  const branchName = overrides.branchName ?? 'staging';
  return {
    branchName,
    branchArn: `arn:aws:amplify:us-east-1:000000000000:apps/${APP_ID}/branches/${branchName}`,
    displayName: branchName,
    description: null,
    stage: 'NONE',
    framework: null,
    createTime: '2026-12-09T10:00:00.000Z',
    updateTime: '2026-12-09T10:00:00.000Z',
    enableAutoBuild: true,
    enableNotification: false,
    enableBasicAuth: false,
    enablePerformanceMode: false,
    enablePullRequestPreview: false,
    enableSkewProtection: false,
    environmentVariables: {},
    customDomains: [],
    activeJobId: '0000000001',
    totalNumberOfJobs: 0,
    thumbnailUrl: null,
    ttl: '5',
    sourceBranch: null,
    tags: {},
    siteUrl: `http://${branchName}.${APP_ID}.localhost:8787/`,
    ...overrides,
  };
}

export function makeJob(overrides: Partial<JobSummary> = {}): JobSummary {
  const jobId = overrides.jobId ?? '1';
  return {
    jobId,
    jobArn: `arn:aws:amplify:us-east-1:000000000000:apps/${APP_ID}/branches/staging/jobs/${jobId}`,
    jobType: null,
    status: 'SUCCEED',
    startTime: '2026-12-09T10:00:00.000Z',
    endTime: '2026-12-09T10:00:02.000Z',
    commitId: null,
    commitMessage: null,
    commitTime: null,
    sourceUrl: null,
    sourceUrlType: null,
    ...overrides,
  };
}

export function makeJobDetail(overrides: Partial<Job> = {}): Job {
  return {
    ...makeJob(overrides),
    steps: [
      {
        stepName: 'DEPLOY',
        status: 'SUCCEED',
        startTime: '2026-12-09T10:00:00.000Z',
        endTime: '2026-12-09T10:00:02.000Z',
        statusReason: null,
        hasLog: true,
        hasArtifacts: true,
      },
    ],
    ...overrides,
  };
}
