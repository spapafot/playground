import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import type { RestModelsService } from './rest-models-service.js';
import { createModelSchema, updateModelSchema } from './schemas.js';

export const REST_MODELS_BASE_PATH = '/rest-apis/:apiId/models';

/** A REST API's models, the JSON schemas of request and response bodies. */
export function createRestModelRoutes(service: RestModelsService) {
  return new Hono()
    .get('/', async (context) =>
      context.json({ models: await service.listModels(context.req.param('apiId') ?? '') }),
    )
    .post('/', validate('json', createModelSchema), async (context) => {
      const model = await service.createModel(
        context.req.param('apiId') ?? '',
        context.req.valid('json'),
      );
      return context.json({ model }, 201);
    })
    .get('/:modelName', async (context) => {
      const model = await service.getModel(
        context.req.param('apiId') ?? '',
        context.req.param('modelName'),
      );
      return context.json({ model });
    })
    .put('/:modelName', validate('json', updateModelSchema), async (context) => {
      const model = await service.updateModel(
        context.req.param('apiId') ?? '',
        context.req.param('modelName'),
        context.req.valid('json'),
      );
      return context.json({ model });
    })
    .delete('/:modelName', async (context) => {
      await service.deleteModel(context.req.param('apiId') ?? '', context.req.param('modelName'));
      return context.body(null, 204);
    });
}
