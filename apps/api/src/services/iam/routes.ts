import { Hono } from 'hono';
import { createAccessKeyRoutes } from './access-keys/routes.js';
import { createAccountRoutes } from './account/routes.js';
import { createGroupRoutes } from './groups/routes.js';
import type { IamService } from './iam-service.js';
import { createPolicyRoutes } from './policies/routes.js';
import { createRoleRoutes } from './roles/routes.js';
import { createUserRoutes } from './users/routes.js';

/** Each area owns one folder and defines its full paths, so all are mounted at the root. */
const AREA_ROUTES: readonly ((service: IamService) => Hono)[] = [
  createAccountRoutes,
  createRoleRoutes,
  createPolicyRoutes,
  createUserRoutes,
  createAccessKeyRoutes,
  createGroupRoutes,
];

export function createIamRoutes(service: IamService): Hono {
  const routes = new Hono();
  for (const createRoutes of AREA_ROUTES) {
    routes.route('/', createRoutes(service));
  }
  return routes;
}
