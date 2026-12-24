import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import { saveTagsSchema } from '../common-schemas.js';
import type { HttpApiService } from './http-api-service.js';
import {
  corsSchema,
  createHttpApiSchema,
  createHttpStageSchema,
  createIntegrationSchema,
  createRouteSchema,
  deployHttpStageSchema,
  reimportApiSchema,
  routeKeySettingsSchema,
  routeSettingsSchema,
  updateHttpStageSchema,
  updateRouteSchema,
} from './schemas.js';

/** HTTP and WebSocket APIs (/http-apis). */
export function createHttpApiRoutes(service: HttpApiService) {
  return new Hono()
    .post('/', validate('json', createHttpApiSchema), async (context) => {
      const api = await service.createHttpApi(context.req.valid('json'));
      return context.json({ api }, 201);
    })
    .get('/:apiId', async (context) =>
      context.json({ api: await service.getHttpApi(context.req.param('apiId')) }),
    )
    .delete('/:apiId', async (context) => {
      await service.deleteHttpApi(context.req.param('apiId'));
      return context.body(null, 204);
    })
    .get('/:apiId/tags', async (context) =>
      context.json({ tags: await service.getTags(context.req.param('apiId')) }),
    )
    .put('/:apiId/tags', validate('json', saveTagsSchema), async (context) => {
      const { tags, loaded } = context.req.valid('json');
      await service.setTags(context.req.param('apiId'), tags, loaded);
      return context.body(null, 204);
    })
    .put('/:apiId/cors', validate('json', corsSchema), async (context) => {
      const api = await service.updateCors(context.req.param('apiId'), context.req.valid('json'));
      return context.json({ api });
    })
    .delete('/:apiId/cors', async (context) => {
      await service.deleteCors(context.req.param('apiId'));
      return context.body(null, 204);
    })
    .put('/:apiId/definition', validate('json', reimportApiSchema), async (context) => {
      const { body, failOnWarnings } = context.req.valid('json');
      const result = await service.reimportApi(context.req.param('apiId'), body, failOnWarnings);
      return context.json(result);
    })
    .get('/:apiId/routes', async (context) =>
      context.json({ routes: await service.listRoutes(context.req.param('apiId')) }),
    )
    .post('/:apiId/routes', validate('json', createRouteSchema), async (context) => {
      const { method, path, integrationId } = context.req.valid('json');
      const route = await service.createRoute(
        context.req.param('apiId'),
        { method, path },
        integrationId ?? null,
      );
      return context.json({ route }, 201);
    })
    .patch('/:apiId/routes/:routeId', validate('json', updateRouteSchema), async (context) => {
      const { method, path, integrationId } = context.req.valid('json');
      const route = await service.updateRoute(
        context.req.param('apiId'),
        context.req.param('routeId'),
        {
          route: method !== undefined && path !== undefined ? { method, path } : undefined,
          integrationId,
        },
      );
      return context.json({ route });
    })
    .delete('/:apiId/routes/:routeId', async (context) => {
      await service.deleteRoute(context.req.param('apiId'), context.req.param('routeId'));
      return context.body(null, 204);
    })
    .get('/:apiId/integrations', async (context) =>
      context.json({ integrations: await service.listIntegrations(context.req.param('apiId')) }),
    )
    .post('/:apiId/integrations', validate('json', createIntegrationSchema), async (context) => {
      const integration = await service.createIntegration(
        context.req.param('apiId'),
        context.req.valid('json'),
      );
      return context.json({ integration }, 201);
    })
    .delete('/:apiId/integrations/:integrationId', async (context) => {
      await service.deleteIntegration(
        context.req.param('apiId'),
        context.req.param('integrationId'),
      );
      return context.body(null, 204);
    })
    .get('/:apiId/stages', async (context) =>
      context.json({ stages: await service.listStages(context.req.param('apiId')) }),
    )
    .post('/:apiId/stages', validate('json', createHttpStageSchema), async (context) => {
      const stage = await service.createStage(
        context.req.param('apiId'),
        context.req.valid('json'),
      );
      return context.json({ stage }, 201);
    })
    .get('/:apiId/stages/:stageName', async (context) => {
      const stage = await service.getStage(
        context.req.param('apiId'),
        context.req.param('stageName'),
      );
      return context.json({ stage });
    })
    .put(
      '/:apiId/stages/:stageName/default-route-settings',
      validate('json', routeSettingsSchema),
      async (context) => {
        const stage = await service.updateDefaultRouteSettings(
          context.req.param('apiId'),
          context.req.param('stageName'),
          context.req.valid('json'),
        );
        return context.json({ stage });
      },
    )
    .put(
      '/:apiId/stages/:stageName/route-settings',
      validate('json', routeKeySettingsSchema),
      async (context) => {
        const { routeKey, ...settings } = context.req.valid('json');
        const stage = await service.updateRouteSettings(
          context.req.param('apiId'),
          context.req.param('stageName'),
          routeKey,
          settings,
        );
        return context.json({ stage });
      },
    )
    .delete('/:apiId/stages/:stageName/route-settings/:routeKey', async (context) => {
      await service.deleteRouteSettings(
        context.req.param('apiId'),
        context.req.param('stageName'),
        context.req.param('routeKey'),
      );
      return context.body(null, 204);
    })
    .patch(
      '/:apiId/stages/:stageName',
      validate('json', updateHttpStageSchema),
      async (context) => {
        await service.updateStage(
          context.req.param('apiId'),
          context.req.param('stageName'),
          context.req.valid('json').autoDeploy,
        );
        return context.body(null, 204);
      },
    )
    .delete('/:apiId/stages/:stageName', async (context) => {
      await service.deleteStage(context.req.param('apiId'), context.req.param('stageName'));
      return context.body(null, 204);
    })
    .post(
      '/:apiId/stages/:stageName/deployments',
      validate('json', deployHttpStageSchema),
      async (context) => {
        const deployment = await service.deployStage(
          context.req.param('apiId'),
          context.req.param('stageName'),
          context.req.valid('json').description,
        );
        return context.json({ deployment }, 201);
      },
    );
}
