/** The API's app and branch DTOs (apps/api/src/services/amplify/amplify-mappers.ts). */
export interface CustomRule {
  source: string;
  target: string;
  /** "301", "302", "200", "404" or "404-200". */
  status: string | null;
  condition: string | null;
}

export interface AmplifyApp {
  appId: string;
  appArn: string;
  name: string;
  description: string | null;
  /** The Git repository URL; null for an app deployed without Git. */
  repository: string | null;
  platform: string | null;
  createTime: string | null;
  updateTime: string | null;
  defaultDomain: string | null;
  iamServiceRoleArn: string | null;
  computeRoleArn: string | null;
  environmentVariables: Record<string, string>;
  enableBranchAutoBuild: boolean;
  enableBranchAutoDeletion: boolean;
  enableAutoBranchCreation: boolean;
  /** App-wide password protection. The credentials are never sent back. */
  enableBasicAuth: boolean;
  customRules: CustomRule[];
  /** The custom headers as the emulator returns them (it stores the YAML as JSON). */
  customHeaders: string | null;
  buildSpec: string | null;
  /** "AMPLIFY_MANAGED" or "AMPLIFY_MANAGED_NO_COOKIES". */
  cacheConfigType: string | null;
  productionBranch: {
    branchName: string | null;
    status: string | null;
    lastDeployTime: string | null;
    thumbnailUrl: string | null;
  } | null;
  wafConfiguration: {
    webAclArn: string | null;
    wafStatus: string | null;
    statusReason: string | null;
  } | null;
  jobComputeType: string | null;
  tags: Record<string, string>;
}

export interface AmplifyBranch {
  branchName: string;
  branchArn: string;
  /** The branch name with "/", "." and "_" as "-"; it names the branch's site. */
  displayName: string;
  description: string | null;
  stage: string | null;
  framework: string | null;
  createTime: string | null;
  updateTime: string | null;
  enableAutoBuild: boolean;
  enableNotification: boolean;
  enableBasicAuth: boolean;
  enablePerformanceMode: boolean;
  enablePullRequestPreview: boolean;
  enableSkewProtection: boolean;
  environmentVariables: Record<string, string>;
  customDomains: string[];
  /** The newest job's ID; "0" before the first job. */
  activeJobId: string | null;
  totalNumberOfJobs: number;
  thumbnailUrl: string | null;
  ttl: string | null;
  sourceBranch: string | null;
  tags: Record<string, string>;
  /**
   * Where Playground serves the branch's site: http://<display name>.<app id>.localhost:<port>/.
   * Null when the display name cannot be a host label (over 63 characters, other characters).
   */
  siteUrl: string | null;
}

export type BranchStage = 'PRODUCTION' | 'BETA' | 'DEVELOPMENT' | 'EXPERIMENTAL' | 'PULL_REQUEST';

export interface CreateBranchInput {
  branchName: string;
  description?: string;
  stage?: BranchStage;
  framework?: string;
  enableAutoBuild?: boolean;
}

export interface CreateAppInput {
  name: string;
  description?: string;
}
