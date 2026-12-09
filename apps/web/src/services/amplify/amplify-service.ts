import { SERVICE_ICONS } from '../../components/service-icons';
import type { ServiceDefinition } from '../types';
import { allAppsRoutes } from './all-apps/all-apps-routes';
import { AMPLIFY_BASE_PATH, amplifyPaths } from './amplify-paths';
import { createRoutes } from './create/create-routes';
import { deploymentsRoutes } from './deployments/deployments-routes';
import { hostingRoutes } from './hosting/hosting-routes';
import { monitoringRoutes } from './monitoring/monitoring-routes';
import { overviewRoutes } from './overview/overview-routes';
import { settingsRoutes } from './settings/settings-routes';

/**
 * Amplify Hosting. Its console is not Cloudscape, so the pages draw their own header and
 * navigation (layout "standalone", DESIGN.md "Amplify pages"). Only lazy pages import the
 * design kit in ui/, which keeps Amplify UI and CodeMirror out of the main chunk.
 */
export const amplifyService: ServiceDefinition = {
  id: 'amplify',
  name: 'Amplify',
  fullName: 'AWS Amplify',
  documentTitleName: 'Amplify',
  description: 'Build, deploy, and host web apps',
  category: 'Front-end Web & Mobile',
  icon: SERVICE_ICONS.amplify,
  basePath: AMPLIFY_BASE_PATH,
  homePath: amplifyPaths.apps,
  navItems: [],
  layout: 'standalone',
  routes: [
    ...allAppsRoutes,
    ...createRoutes,
    ...overviewRoutes,
    ...deploymentsRoutes,
    ...settingsRoutes,
    ...hostingRoutes,
    ...monitoringRoutes,
  ],
};
