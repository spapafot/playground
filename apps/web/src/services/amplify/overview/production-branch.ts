import type { AmplifyApp, AmplifyBranch } from '../amplify-types';

function createdAt(branch: AmplifyBranch): number {
  const time = branch.createTime ? new Date(branch.createTime).getTime() : Number.NaN;
  return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time;
}

/**
 * The branch the console marks "Production branch". The emulator never reports the app's
 * productionBranch, so this falls back to a PRODUCTION stage branch, then the oldest branch
 * (the first branch of a new app is its production branch on AWS).
 */
export function productionBranchOf(
  app: AmplifyApp,
  branches: readonly AmplifyBranch[],
): AmplifyBranch | undefined {
  const reported = app.productionBranch?.branchName;
  const byReport = reported ? branches.find((branch) => branch.branchName === reported) : undefined;
  if (byReport) {
    return byReport;
  }
  const byStage = branches.find((branch) => branch.stage === 'PRODUCTION');
  if (byStage) {
    return byStage;
  }
  return [...branches].sort((first, second) => createdAt(first) - createdAt(second))[0];
}
