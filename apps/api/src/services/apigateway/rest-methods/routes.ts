import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { restMethodName } from '../rest-apis/schemas.js';
import type { RestMethodsService } from './rest-methods-service.js';
import {
  createIntegrationResponseSchema,
  createMethodResponseSchema,
  integrationRequestSchema,
  methodRequestSchema,
  statusCode,
  updateIntegrationResponseSchema,
  updateMethodResponseSchema,
} from './schemas.js';

const methodParams = z.object({
  apiId: z.string().min(1),
  resourceId: z.string().min(1),
  httpMethod: restMethodName,
});
const responseParams = methodParams.extend({ statusCode });

function methodKey(params: z.infer<typeof methodParams>) {
  return { restApiId: params.apiId, resourceId: params.resourceId, httpMethod: params.httpMethod };
}

/** Where the routes that edit one REST method are mounted. */
export const REST_METHOD_BASE_PATH = '/rest-apis/:apiId/resources/:resourceId/methods/:httpMethod';

/** Editing one REST method: its request, integration and responses. */
export function createRestMethodRoutes(service: RestMethodsService) {
  return new Hono()
    .put(
      '/method-request',
      validate('param', methodParams),
      validate('json', methodRequestSchema),
      async (context) => {
        const method = await service.updateMethodRequest(
          methodKey(context.req.valid('param')),
          context.req.valid('json'),
        );
        return context.json({ method });
      },
    )
    .put(
      '/integration-request',
      validate('param', methodParams),
      validate('json', integrationRequestSchema),
      async (context) => {
        const method = await service.updateIntegrationRequest(
          methodKey(context.req.valid('param')),
          context.req.valid('json'),
        );
        return context.json({ method });
      },
    )
    .post(
      '/method-responses',
      validate('param', methodParams),
      validate('json', createMethodResponseSchema),
      async (context) => {
        const { statusCode: code, ...input } = context.req.valid('json');
        const key = methodKey(context.req.valid('param'));
        const method = await service.createMethodResponse(key, code, input);
        return context.json({ method }, 201);
      },
    )
    .put(
      '/method-responses/:statusCode',
      validate('param', responseParams),
      validate('json', updateMethodResponseSchema),
      async (context) => {
        const params = context.req.valid('param');
        const method = await service.updateMethodResponse(
          methodKey(params),
          params.statusCode,
          context.req.valid('json'),
        );
        return context.json({ method });
      },
    )
    .delete('/method-responses/:statusCode', validate('param', responseParams), async (context) => {
      const params = context.req.valid('param');
      await service.deleteMethodResponse(methodKey(params), params.statusCode);
      return context.body(null, 204);
    })
    .post(
      '/integration-responses',
      validate('param', methodParams),
      validate('json', createIntegrationResponseSchema),
      async (context) => {
        const { statusCode: code, ...input } = context.req.valid('json');
        const key = methodKey(context.req.valid('param'));
        const method = await service.createIntegrationResponse(key, code, input);
        return context.json({ method }, 201);
      },
    )
    .put(
      '/integration-responses/:statusCode',
      validate('param', responseParams),
      validate('json', updateIntegrationResponseSchema),
      async (context) => {
        const params = context.req.valid('param');
        const method = await service.updateIntegrationResponse(
          methodKey(params),
          params.statusCode,
          context.req.valid('json'),
        );
        return context.json({ method });
      },
    )
    .delete(
      '/integration-responses/:statusCode',
      validate('param', responseParams),
      async (context) => {
        const params = context.req.valid('param');
        await service.deleteIntegrationResponse(methodKey(params), params.statusCode);
        return context.body(null, 204);
      },
    );
}
