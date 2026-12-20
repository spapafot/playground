import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import {
  createRouteSchema,
  createStageSchema,
  createWebSocketApiSchema,
  deployStageSchema,
  updateRouteSchema,
  updateWebSocketApiSchema,
} from './schemas.js';
import type { WebSocketApiService } from './websocket-api-service.js';

/** WebSocket APIs (/websocket-apis); listing and deleting go through /apis like the others. */
export function createWebSocketApiRoutes(service: WebSocketApiService) {
  return new Hono()
    .post('/', validate('json', createWebSocketApiSchema), async (context) => {
      const api = await service.createApi(context.req.valid('json'));
      return context.json({ api }, 201);
    })
    .get('/:apiId', async (context) =>
      context.json({ api: await service.getApi(context.req.param('apiId')) }),
    )
    .put('/:apiId', validate('json', updateWebSocketApiSchema), async (context) => {
      const api = await service.updateApi(context.req.param('apiId'), context.req.valid('json'));
      return context.json({ api });
    })
    .get('/:apiId/routes', async (context) =>
      context.json({ routes: await service.listRoutes(context.req.param('apiId')) }),
    )
    .post('/:apiId/routes', validate('json', createRouteSchema), async (context) => {
      const routes = await service.createRoute(
        context.req.param('apiId'),
        context.req.valid('json'),
      );
      return context.json({ routes }, 201);
    })
    .put('/:apiId/routes/:routeId', validate('json', updateRouteSchema), async (context) => {
      const routes = await service.updateRoute(
        context.req.param('apiId'),
        context.req.param('routeId'),
        context.req.valid('json'),
      );
      return context.json({ routes });
    })
    .delete('/:apiId/routes/:routeId', async (context) => {
      await service.deleteRoute(context.req.param('apiId'), context.req.param('routeId'));
      return context.body(null, 204);
    })
    .get('/:apiId/stages', async (context) =>
      context.json({ stages: await service.listStages(context.req.param('apiId')) }),
    )
    .post('/:apiId/stages', validate('json', createStageSchema), async (context) => {
      const stages = await service.createStage(
        context.req.param('apiId'),
        context.req.valid('json'),
      );
      return context.json({ stages }, 201);
    })
    .delete('/:apiId/stages/:stageName', async (context) => {
      await service.deleteStage(context.req.param('apiId'), context.req.param('stageName'));
      return context.body(null, 204);
    })
    .post('/:apiId/deployments', validate('json', deployStageSchema), async (context) => {
      const { stageName, description } = context.req.valid('json');
      const stages = await service.deployStage(context.req.param('apiId'), stageName, description);
      return context.json({ stages }, 201);
    });
}
