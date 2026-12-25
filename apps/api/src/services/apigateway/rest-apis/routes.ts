import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import { saveTagsSchema } from '../common-schemas.js';
import type { RestApiService } from './rest-api-service.js';
import {
  createMethodSchema,
  createResourceSchema,
  createRestApiSchema,
  deployRestApiSchema,
  restMethodName,
  testInvokeSchema,
} from './schemas.js';

function validationError(message: string) {
  return { error: { code: 'VALIDATION_ERROR', message } };
}

/** REST APIs (/rest-apis). */
export function createRestApiRoutes(service: RestApiService) {
  return new Hono()
    .post('/', validate('json', createRestApiSchema), async (context) => {
      const restApi = await service.createRestApi(context.req.valid('json'));
      return context.json({ restApi }, 201);
    })
    .get('/:apiId', async (context) =>
      context.json({ restApi: await service.getRestApi(context.req.param('apiId')) }),
    )
    .delete('/:apiId', async (context) => {
      await service.deleteRestApi(context.req.param('apiId'));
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
    .get('/:apiId/resources', async (context) =>
      context.json({ resources: await service.listResources(context.req.param('apiId')) }),
    )
    .post('/:apiId/resources', validate('json', createResourceSchema), async (context) => {
      const { parentId, pathPart } = context.req.valid('json');
      const resource = await service.createResource(context.req.param('apiId'), parentId, pathPart);
      return context.json({ resource }, 201);
    })
    .delete('/:apiId/resources/:resourceId', async (context) => {
      await service.deleteResource(context.req.param('apiId'), context.req.param('resourceId'));
      return context.body(null, 204);
    })
    .post(
      '/:apiId/resources/:resourceId/methods',
      validate('json', createMethodSchema),
      async (context) => {
        const method = await service.createMethod(
          context.req.param('apiId'),
          context.req.param('resourceId'),
          context.req.valid('json'),
        );
        return context.json({ method }, 201);
      },
    )
    .get('/:apiId/resources/:resourceId/methods/:httpMethod', async (context) => {
      const httpMethod = restMethodName.safeParse(context.req.param('httpMethod'));
      if (!httpMethod.success) return context.json(validationError('Unknown HTTP method'), 400);
      const method = await service.getMethod(
        context.req.param('apiId'),
        context.req.param('resourceId'),
        httpMethod.data,
      );
      return context.json({ method });
    })
    .delete('/:apiId/resources/:resourceId/methods/:httpMethod', async (context) => {
      const httpMethod = restMethodName.safeParse(context.req.param('httpMethod'));
      if (!httpMethod.success) return context.json(validationError('Unknown HTTP method'), 400);
      await service.deleteMethod(
        context.req.param('apiId'),
        context.req.param('resourceId'),
        httpMethod.data,
      );
      return context.body(null, 204);
    })
    .post(
      '/:apiId/resources/:resourceId/methods/:httpMethod/test',
      validate('json', testInvokeSchema),
      async (context) => {
        const httpMethod = restMethodName.safeParse(context.req.param('httpMethod'));
        if (!httpMethod.success) return context.json(validationError('Unknown HTTP method'), 400);
        const result = await service.testInvokeMethod(
          context.req.param('apiId'),
          context.req.param('resourceId'),
          httpMethod.data,
          context.req.valid('json'),
        );
        return context.json({ result });
      },
    )
    .get('/:apiId/stages', async (context) =>
      context.json({ stages: await service.listStages(context.req.param('apiId')) }),
    )
    .post('/:apiId/deployments', validate('json', deployRestApiSchema), async (context) => {
      const deployment = await service.deploy(
        context.req.param('apiId'),
        context.req.valid('json'),
      );
      return context.json({ deployment }, 201);
    })
    .delete('/:apiId/stages/:stageName', async (context) => {
      await service.deleteStage(context.req.param('apiId'), context.req.param('stageName'));
      return context.body(null, 204);
    });
}
