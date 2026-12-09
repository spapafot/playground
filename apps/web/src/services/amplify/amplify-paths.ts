export const AMPLIFY_BASE_PATH = '/amplify';

const APPS_PATH = `${AMPLIFY_BASE_PATH}/apps`;
const CREATE_PATH = `${AMPLIFY_BASE_PATH}/create`;

function appPath(appId: string, suffix: string): string {
  return `${APPS_PATH}/${encodeURIComponent(appId)}/${suffix}`;
}

/** Playground's Amplify routes, which keep the console's paths (docs/screens/amplify.md). */
export const amplifyPaths = {
  apps: APPS_PATH,
  createSource: `${CREATE_PATH}/add-repo`,
  createRepoBranch: `${CREATE_PATH}/repo-branch`,
  createAppSettings: `${CREATE_PATH}/app-settings`,
  createReview: `${CREATE_PATH}/review`,
  manualDeploy: `${CREATE_PATH}/manual-deploy/configure`,
  app: (appId: string) => `${APPS_PATH}/${encodeURIComponent(appId)}`,
  overview: (appId: string) => appPath(appId, 'overview'),
  deployments: (appId: string, branchName: string) =>
    appPath(appId, `branches/${encodeURIComponent(branchName)}/deployments`),
  generalSettings: (appId: string) => appPath(appId, 'general'),
  editGeneralSettings: (appId: string) => appPath(appId, 'general/edit'),
  serviceRole: (appId: string) => appPath(appId, 'general/service-role'),
  repositorySettings: (appId: string) => appPath(appId, 'general/repository'),
  branchSettings: (appId: string) => appPath(appId, 'repository'),
  accessControl: (appId: string) => appPath(appId, 'access'),
  editAccessControl: (appId: string) => appPath(appId, 'access/edit'),
  notifications: (appId: string) => appPath(appId, 'notifications'),
  editNotifications: (appId: string) => appPath(appId, 'notifications/edit'),
  domains: (appId: string) => appPath(appId, 'domains'),
  addDomain: (appId: string) => appPath(appId, 'domains/add'),
  headers: (appId: string) => appPath(appId, 'headers'),
  redirects: (appId: string) => appPath(appId, 'redirects'),
  editRedirects: (appId: string) => appPath(appId, 'redirects/edit'),
  firewall: (appId: string) => appPath(appId, 'firewall'),
  addFirewall: (appId: string) => appPath(appId, 'firewall/add'),
  accessLogs: (appId: string) => appPath(appId, 'access-logs'),
  alarms: (appId: string) => appPath(appId, 'alarms'),
  metrics: (appId: string) => appPath(appId, 'metrics'),
};
