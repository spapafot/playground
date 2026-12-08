import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { ServiceDefinition } from '../types';
import { accountSettingsRoutes } from './account-settings/account-settings-routes';
import { clustersRoutes } from './clusters/clusters-routes';
import { ECS_BASE_PATH, ecsPaths } from './ecs-paths';
import { taskDefinitionsRoutes } from './task-definitions/task-definitions-routes';

/** The console's side nav with only what Playground has: namespaces, daemons and gateways not. */
const NAV_ITEMS: SideNavigationProps.Item[] = [
  { type: 'link', text: 'Clusters', href: ecsPaths.clusters },
  { type: 'link', text: 'Task definitions', href: ecsPaths.taskDefinitions },
  { type: 'link', text: 'Account settings', href: ecsPaths.accountSettings },
];

export const ecsService: ServiceDefinition = {
  id: 'ecs',
  name: 'ECS',
  fullName: 'Amazon Elastic Container Service',
  documentTitleName: 'Elastic Container Service',
  description: 'Run and manage containers',
  category: 'Containers',
  icon: SERVICE_ICONS.ecs,
  basePath: ECS_BASE_PATH,
  homePath: ecsPaths.clusters,
  navItems: NAV_ITEMS,
  routes: [...clustersRoutes, ...taskDefinitionsRoutes, ...accountSettingsRoutes],
};
