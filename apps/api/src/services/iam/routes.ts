import { Hono } from 'hono';
import { createAccessAnalyzerRoutes } from './access-analyzer/routes.js';
import { createAccessKeyRoutes } from './access-keys/routes.js';
import { createAccountSettingsRoutes } from './account-settings/routes.js';
import { createAccountRoutes } from './account/routes.js';
import { createCredentialReportRoutes } from './credential-report/routes.js';
import { createGroupRoutes } from './groups/routes.js';
import { createIdentityProviderRoutes } from './identity-providers/routes.js';
import { createLastAccessedRoutes } from './last-accessed/routes.js';
import { createPolicyActionsRoutes } from './policy-actions/routes.js';
import { createProtectedEntitiesRoutes } from './protected-entities/routes.js';
import type { IamAreaRoutes, IamContext } from './iam-context.js';
import type { IamService } from './iam-service.js';
import { createPermissionsBoundaryRoutes } from './permissions-boundaries/routes.js';
import { createPolicyRoutes } from './policies/routes.js';
import { createPolicySimulatorRoutes } from './policy-simulator/routes.js';
import { createRoleRoutes } from './roles/routes.js';
import { createUserCredentialRoutes } from './user-credentials/routes.js';
import { createUserRoutes } from './users/routes.js';

/** Each area owns one folder and defines its full paths, so all are mounted at the root. */
const SERVICE_AREA_ROUTES: readonly ((service: IamService) => Hono)[] = [
  createAccountRoutes,
  createRoleRoutes,
  createPolicyRoutes,
  createUserRoutes,
  createAccessKeyRoutes,
  createGroupRoutes,
];

/** The areas added after the split take the clients instead of the combined service. */
const CONTEXT_AREA_ROUTES: readonly IamAreaRoutes[] = [
  createAccountSettingsRoutes,
  createIdentityProviderRoutes,
  createPermissionsBoundaryRoutes,
  createUserCredentialRoutes,
  createPolicySimulatorRoutes,
  createCredentialReportRoutes,
  createLastAccessedRoutes,
  createAccessAnalyzerRoutes,
  createPolicyActionsRoutes,
  createProtectedEntitiesRoutes,
];

export function createIamRoutes(service: IamService, context: IamContext): Hono {
  const routes = new Hono();
  for (const createRoutes of SERVICE_AREA_ROUTES) {
    routes.route('/', createRoutes(service));
  }
  for (const createRoutes of CONTEXT_AREA_ROUTES) {
    routes.route('/', createRoutes(context));
  }
  return routes;
}
