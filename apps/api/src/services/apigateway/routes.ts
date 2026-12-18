import { Hono } from 'hono';
import type { ApigatewayService } from './apis/apis-service.js';
import { createHttpApiRoutes } from './http-apis/routes.js';
import type { HttpApiService } from './http-apis/http-api-service.js';
import { createRestApiRoutes } from './rest-apis/routes.js';
import type { RestApiService } from './rest-apis/rest-api-service.js';

export interface ApigatewayServices {
  apis: ApigatewayService;
  httpApis: HttpApiService;
  restApis: RestApiService;
}

export function createApigatewayRoutes(services: ApigatewayServices) {
  return new Hono()
    .get('/apis', async (context) => context.json({ apis: await services.apis.listApis() }))
    .get('/account', async (context) =>
      context.json({ account: await services.restApis.getAccount() }),
    )
    .route('/http-apis', createHttpApiRoutes(services.httpApis))
    .route('/rest-apis', createRestApiRoutes(services.restApis));
}
