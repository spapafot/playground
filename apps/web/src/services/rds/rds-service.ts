import { SERVICE_ICONS } from '../../components/service-icons';
import type { ServiceDefinition } from '../types';
import { backupsRoutes } from './backups/backups-routes';
import { connectionsRoutes } from './connections/connections-routes';
import { createRoutes } from './create/create-routes';
import { databasesRoutes } from './databases/databases-routes';
import { groupsRoutes } from './groups/groups-routes';
import { operationsRoutes } from './operations/operations-routes';
import { buildRdsNavItems } from './rds-navigation';
import { withRecommendationBadge } from './RdsSideNavigation';
import { RDS_BASE_PATH, rdsPaths } from './rds-paths';
import { reservationsRoutes } from './reservations/reservations-routes';

// The console names the service "Aurora and RDS" in its side nav, breadcrumbs and titles
const CONSOLE_NAME = 'Aurora and RDS';

export const rdsService: ServiceDefinition = {
  id: 'rds',
  name: CONSOLE_NAME,
  fullName: CONSOLE_NAME,
  documentTitleName: CONSOLE_NAME,
  description: 'Managed relational database service with PostgreSQL and MySQL endpoints',
  category: 'Database',
  icon: SERVICE_ICONS.rds,
  basePath: RDS_BASE_PATH,
  homePath: rdsPaths.dashboard,
  navItems: buildRdsNavItems(),
  // Each area keeps its own list; the paths of different areas never share a pattern
  routes: withRecommendationBadge([
    ...operationsRoutes,
    ...createRoutes,
    ...databasesRoutes,
    ...backupsRoutes,
    ...groupsRoutes,
    ...connectionsRoutes,
    ...reservationsRoutes,
  ]),
};
