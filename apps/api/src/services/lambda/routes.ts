import { Hono } from 'hono';
import { createAsyncInvocationRoutes } from './async-invocation/routes.js';
import { createCodeRoutes } from './code/routes.js';
import { createCapacityProvidersRoutes } from './capacity-providers/routes.js';
import { createCodeSigningRoutes } from './code-signing/routes.js';
import { createConcurrencyRoutes } from './concurrency/routes.js';
import { createDashboardRoutes } from './dashboard/routes.js';
import { createDurableExecutionsRoutes } from './durable-executions/routes.js';
import { createExecutionRoleRoutes } from './execution-role/routes.js';
import { createFunctionUrlRoutes } from './function-url/routes.js';
import { createFunctionsRoutes } from './functions/routes.js';
import { createInvocationsRoutes } from './invocations/routes.js';
import type { LambdaAreaRoutes, LambdaContext } from './lambda-context.js';
import { createLayersRoutes } from './layers/routes.js';
import { createMicrovmsRoutes } from './microvms/routes.js';
import { createMonitoringRoutes } from './monitoring/routes.js';
import { createNetworkConnectorsRoutes } from './network-connectors/routes.js';
import { createPermissionsRoutes } from './permissions/routes.js';
import { createPushTriggersRoutes } from './push-triggers/routes.js';
import { createRdsDatabasesRoutes } from './rds-databases/routes.js';
import { createResourceOptionsRoutes } from './resource-options/routes.js';
import { createTagsRoutes } from './tags/routes.js';
import { createTestEventsRoutes } from './test-events/routes.js';
import { createTriggersRoutes } from './triggers/routes.js';
import { createVersionsRoutes } from './versions/routes.js';
import { createWebFunctionsRoutes } from './web-functions/routes.js';

/** Each area owns one folder and defines its full paths, so they all mount at the module root. */
const AREA_ROUTES: readonly LambdaAreaRoutes[] = [
  createFunctionsRoutes,
  createCodeRoutes,
  createLayersRoutes,
  createInvocationsRoutes,
  createPermissionsRoutes,
  createTriggersRoutes,
  createPushTriggersRoutes,
  createVersionsRoutes,
  createFunctionUrlRoutes,
  createMonitoringRoutes,
  createConcurrencyRoutes,
  createAsyncInvocationRoutes,
  createResourceOptionsRoutes,
  createTagsRoutes,
  createRdsDatabasesRoutes,
  createExecutionRoleRoutes,
  createCodeSigningRoutes,
  createCapacityProvidersRoutes,
  createDashboardRoutes,
  createNetworkConnectorsRoutes,
  createWebFunctionsRoutes,
  createMicrovmsRoutes,
  createTestEventsRoutes,
  createDurableExecutionsRoutes,
];

export function createLambdaRoutes(context: LambdaContext): Hono {
  const routes = new Hono();
  for (const createRoutes of AREA_ROUTES) {
    routes.route('/', createRoutes(context));
  }
  return routes;
}
