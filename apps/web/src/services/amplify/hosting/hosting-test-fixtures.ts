import type { mockApi } from '../../../test/test-utils';
import type { AmplifyApp, AmplifyBranch } from '../amplify-types';
import { APP_ID, makeApp, makeBranch } from '../deployments/test-fixtures';

type ApiRoutes = Parameters<typeof mockApi>[0];

/** Test data for the Hosting, Monitoring and App settings page tests. */
export const APP_PATH = `/api/amplify/apps/${APP_ID}`;

export function appPath(suffix: string): string {
  return `${APP_PATH}${suffix}`;
}

/** The app and branch routes every app page loads: one app with "main" and "dev". */
export function appRoutes(
  app: Partial<AmplifyApp> = {},
  branches: AmplifyBranch[] = [
    makeBranch({ branchName: 'main', stage: 'PRODUCTION' }),
    makeBranch({ branchName: 'dev' }),
  ],
): ApiRoutes {
  return {
    [APP_PATH]: { body: { app: makeApp(app) } },
    [appPath('/branches')]: { body: { branches } },
  };
}

export { APP_ID, makeApp, makeBranch };
