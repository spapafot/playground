import { SERVICE_ICONS } from '../../components/service-icons';
import type { ServiceDefinition } from '../types';
import { applicationsRoutes } from './applications/applications-routes';
import { authenticationRoutes } from './authentication/authentication-routes';
import { COGNITO_BASE_PATH, cognitoPaths } from './cognito-paths';
import { POOL_CHROME, USER_POOLS_BREADCRUMB } from './cognito-route-helpers';
import { PoolRedirectPage } from './pool/PoolNavigation';
import { poolsRoutes } from './pools/pools-routes';
import { providersRoutes } from './providers/providers-routes';
import { usersGroupsRoutes } from './users-groups/users-groups-routes';

/** Cognito user pools. Identity pools are out of scope, so the service nav lists pools only. */
export const cognitoService: ServiceDefinition = {
  id: 'cognito',
  name: 'Cognito',
  fullName: 'Amazon Cognito',
  documentTitleName: 'Cognito',
  description: 'Add user sign-up, sign-in, and access control to your applications',
  category: 'Security, Identity, & Compliance',
  icon: SERVICE_ICONS.cognito,
  basePath: COGNITO_BASE_PATH,
  homePath: cognitoPaths.userPools,
  navItems: [{ type: 'link', text: 'User pools', href: cognitoPaths.userPools }],
  routes: [
    // The pools area holds the static /user-pools/provisioned-limits, so it comes first
    ...poolsRoutes,
    ...usersGroupsRoutes,
    ...applicationsRoutes,
    ...authenticationRoutes,
    ...providersRoutes,
    {
      path: cognitoPaths.poolPattern,
      component: PoolRedirectPage,
      pageTitle: (params) => `Overview | ${params.poolId ?? ''}`,
      breadcrumbs: () => [USER_POOLS_BREADCRUMB],
      ...POOL_CHROME,
    },
  ],
};
