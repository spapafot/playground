import { Hono } from 'hono';
import { createCodeRoutes } from './code/routes.js';
import { createConcurrencyRoutes } from './concurrency/routes.js';
import { createFunctionUrlRoutes } from './function-url/routes.js';
import { createFunctionsRoutes } from './functions/routes.js';
import { createInvocationsRoutes } from './invocations/routes.js';
import type { LambdaAreaRoutes, LambdaContext } from './lambda-context.js';
import { createMonitoringRoutes } from './monitoring/routes.js';
import { createPermissionsRoutes } from './permissions/routes.js';
import { createTriggersRoutes } from './triggers/routes.js';
import { createVersionsRoutes } from './versions/routes.js';

/** Each area owns one folder and defines its full paths, so they all mount at the module root. */
const AREA_ROUTES: readonly LambdaAreaRoutes[] = [
  createFunctionsRoutes,
  createCodeRoutes,
  createInvocationsRoutes,
  createPermissionsRoutes,
  createTriggersRoutes,
  createVersionsRoutes,
  createFunctionUrlRoutes,
  createMonitoringRoutes,
  createConcurrencyRoutes,
];

export function createLambdaRoutes(context: LambdaContext): Hono {
  const routes = new Hono();
  for (const createRoutes of AREA_ROUTES) {
    routes.route('/', createRoutes(context));
  }
  return routes;
}
