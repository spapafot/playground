import { Hono } from 'hono';
import { createApplicationsRoutes } from './applications/routes.js';
import { createAuthenticationRoutes } from './authentication/routes.js';
import type { CognitoAreaRoutes, CognitoContext } from './cognito-context.js';
import { createIdentityPoolRoutes } from './identity-pools/routes.js';
import { createPoolsRoutes } from './pools/routes.js';
import { createProvidersRoutes } from './providers/routes.js';
import { createReplicaRoutes } from './replicas/routes.js';
import { createSecurityRoutes } from './security/routes.js';
import { createUserPoolRoutes } from './user-pool-routes.js';
import { createUsersGroupsRoutes } from './users-groups/routes.js';

/**
 * Each area owns one folder and defines its full paths, mostly under /user-pools/:poolId/, so
 * they are all mounted at the module root. The shared pool detail comes last: its
 * /user-pools/:poolId would otherwise answer before an area's static /user-pools/<segment>.
 */
const AREA_ROUTES: readonly CognitoAreaRoutes[] = [
  createPoolsRoutes,
  createUsersGroupsRoutes,
  createApplicationsRoutes,
  createAuthenticationRoutes,
  createProvidersRoutes,
  createSecurityRoutes,
  createReplicaRoutes,
  createIdentityPoolRoutes,
  createUserPoolRoutes,
];

export function createCognitoRoutes(context: CognitoContext): Hono {
  const routes = new Hono();
  for (const createRoutes of AREA_ROUTES) {
    routes.route('/', createRoutes(context));
  }
  return routes;
}
