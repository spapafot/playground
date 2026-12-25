import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import type { RestAuthorizersService } from './rest-authorizers-service.js';
import { authorizerSchema, testAuthorizerSchema, updateAuthorizerSchema } from './schemas.js';

export const REST_AUTHORIZERS_BASE_PATH = '/rest-apis/:apiId/authorizers';

/** A REST API's authorizers (Lambda token, Lambda request and Cognito). */
export function createRestAuthorizerRoutes(service: RestAuthorizersService) {
  return new Hono()
    .get('/', async (context) =>
      context.json({
        authorizers: await service.listAuthorizers(context.req.param('apiId') ?? ''),
      }),
    )
    .post('/', validate('json', authorizerSchema), async (context) => {
      const authorizer = await service.createAuthorizer(
        context.req.param('apiId') ?? '',
        context.req.valid('json'),
      );
      return context.json({ authorizer }, 201);
    })
    .get('/:authorizerId', async (context) => {
      const authorizer = await service.getAuthorizer(
        context.req.param('apiId') ?? '',
        context.req.param('authorizerId'),
      );
      return context.json({ authorizer });
    })
    .put('/:authorizerId', validate('json', updateAuthorizerSchema), async (context) => {
      const authorizer = await service.updateAuthorizer(
        context.req.param('apiId') ?? '',
        context.req.param('authorizerId'),
        context.req.valid('json'),
      );
      return context.json({ authorizer });
    })
    .delete('/:authorizerId', async (context) => {
      await service.deleteAuthorizer(
        context.req.param('apiId') ?? '',
        context.req.param('authorizerId'),
      );
      return context.body(null, 204);
    })
    .post('/:authorizerId/test', validate('json', testAuthorizerSchema), async (context) => {
      const result = await service.testAuthorizer(
        context.req.param('apiId') ?? '',
        context.req.param('authorizerId'),
        context.req.valid('json'),
      );
      return context.json({ result });
    });
}
