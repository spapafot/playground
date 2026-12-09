import type { App, Branch, CustomRule } from '@aws-sdk/client-amplify';
import { siteUrlFor } from '../../hosted-sites.js';

export interface CustomRuleDto {
  source: string;
  target: string;
  /** "301", "302", "200", "404" or "404-200". */
  status: string | null;
  condition: string | null;
}

export interface AppDto {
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
  /** App-wide password protection. The credentials come back hashed, so they are never sent. */
  enableBasicAuth: boolean;
  customRules: CustomRuleDto[];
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

export interface BranchDto {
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
   * Where Playground serves the branch's site, see hosted-sites.ts. Null when the display name
   * cannot be a host label.
   */
  siteUrl: string | null;
}

function isoOrNull(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

function toCustomRuleDto(rule: CustomRule): CustomRuleDto {
  return {
    source: rule.source ?? '',
    target: rule.target ?? '',
    status: rule.status ?? null,
    condition: rule.condition ?? null,
  };
}

export function toAppDto(app: Partial<App>): AppDto {
  const productionBranch = app.productionBranch;
  const wafConfiguration = app.wafConfiguration;
  return {
    appId: app.appId ?? '',
    appArn: app.appArn ?? '',
    name: app.name ?? '',
    description: app.description || null,
    repository: app.repository || null,
    platform: app.platform ?? null,
    createTime: isoOrNull(app.createTime),
    updateTime: isoOrNull(app.updateTime),
    defaultDomain: app.defaultDomain ?? null,
    iamServiceRoleArn: app.iamServiceRoleArn || null,
    computeRoleArn: app.computeRoleArn || null,
    environmentVariables: app.environmentVariables ?? {},
    enableBranchAutoBuild: app.enableBranchAutoBuild ?? false,
    enableBranchAutoDeletion: app.enableBranchAutoDeletion ?? false,
    enableAutoBranchCreation: app.enableAutoBranchCreation ?? false,
    enableBasicAuth: app.enableBasicAuth ?? false,
    customRules: (app.customRules ?? []).map(toCustomRuleDto),
    customHeaders: app.customHeaders || null,
    buildSpec: app.buildSpec || null,
    cacheConfigType: app.cacheConfig?.type ?? null,
    productionBranch: productionBranch
      ? {
          branchName: productionBranch.branchName ?? null,
          status: productionBranch.status ?? null,
          lastDeployTime: isoOrNull(productionBranch.lastDeployTime),
          thumbnailUrl: productionBranch.thumbnailUrl ?? null,
        }
      : null,
    wafConfiguration: wafConfiguration
      ? {
          webAclArn: wafConfiguration.webAclArn ?? null,
          wafStatus: wafConfiguration.wafStatus ?? null,
          statusReason: wafConfiguration.statusReason ?? null,
        }
      : null,
    jobComputeType: app.jobConfig?.buildComputeType ?? null,
    tags: app.tags ?? {},
  };
}

export function toBranchDto(branch: Partial<Branch>, appId: string, apiPort: number): BranchDto {
  const branchName = branch.branchName ?? '';
  const displayName = branch.displayName || branchName;
  return {
    branchName,
    branchArn: branch.branchArn ?? '',
    displayName,
    description: branch.description || null,
    stage: branch.stage ?? null,
    framework: branch.framework || null,
    createTime: isoOrNull(branch.createTime),
    updateTime: isoOrNull(branch.updateTime),
    enableAutoBuild: branch.enableAutoBuild ?? false,
    enableNotification: branch.enableNotification ?? false,
    enableBasicAuth: branch.enableBasicAuth ?? false,
    enablePerformanceMode: branch.enablePerformanceMode ?? false,
    enablePullRequestPreview: branch.enablePullRequestPreview ?? false,
    enableSkewProtection: branch.enableSkewProtection ?? false,
    environmentVariables: branch.environmentVariables ?? {},
    customDomains: branch.customDomains ?? [],
    activeJobId: branch.activeJobId ?? null,
    totalNumberOfJobs: Number(branch.totalNumberOfJobs ?? 0),
    thumbnailUrl: branch.thumbnailUrl ?? null,
    ttl: branch.ttl ?? null,
    sourceBranch: branch.sourceBranch ?? null,
    tags: branch.tags ?? {},
    siteUrl: siteUrlFor(apiPort, appId, displayName),
  };
}
