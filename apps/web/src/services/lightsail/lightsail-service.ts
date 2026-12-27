import { SERVICE_ICONS } from '../../components/service-icons';
import type { ServiceDefinition } from '../types';
import { containersRoutes } from './containers/containers-routes';
import { databasesRoutes } from './databases/databases-routes';
import { domainsRoutes } from './domains/domains-routes';
import { gettingStartedRoutes } from './getting-started/getting-started-routes';
import { instancesRoutes } from './instances/instances-routes';
import { buildLightsailNavItems } from './lightsail-navigation';
import { LIGHTSAIL_BASE_PATH, lightsailPaths } from './lightsail-paths';
import { monitoringRoutes } from './monitoring/monitoring-routes';
import { networkingRoutes } from './networking/networking-routes';
import { snapshotsRoutes } from './snapshots/snapshots-routes';
import { storageRoutes } from './storage/storage-routes';
import { webAddressesRoutes } from './web-addresses/web-addresses-routes';

export const lightsailService: ServiceDefinition = {
  id: 'lightsail',
  name: 'Lightsail',
  fullName: 'Amazon Lightsail',
  // The console's side nav has no title; the shell always shows one
  navigationTitle: 'Lightsail',
  documentTitleName: 'Lightsail',
  description: 'Virtual private servers, containers, databases and storage with simple plans',
  category: 'Compute',
  icon: SERVICE_ICONS.lightsail,
  basePath: LIGHTSAIL_BASE_PATH,
  // The console opens on its Instances page
  homePath: lightsailPaths.instances,
  navItems: buildLightsailNavItems(),
  // Each area keeps its own list; the paths of different areas never share a pattern
  routes: [
    ...gettingStartedRoutes,
    ...instancesRoutes,
    ...containersRoutes,
    ...databasesRoutes,
    ...networkingRoutes,
    ...storageRoutes,
    ...domainsRoutes,
    ...webAddressesRoutes,
    ...snapshotsRoutes,
    ...monitoringRoutes,
  ],
};
