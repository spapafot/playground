import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { MAX_ACCESS_KEY_DESCRIPTION_LENGTH } from '../iam-schemas.js';
import type { IamService } from '../iam-service.js';

const createAccessKeySchema = z.object({
  description: z.string().max(MAX_ACCESS_KEY_DESCRIPTION_LENGTH).optional(),
});

const updateAccessKeySchema = z.object({ status: z.enum(['Active', 'Inactive']) });

export function createAccessKeyRoutes(service: IamService): Hono {
  const routes = new Hono();
  routes.get('/users/:name/access-keys', async (context) =>
    context.json({ accessKeys: await service.listAccessKeys(context.req.param('name')) }),
  );
  routes.post(
    '/users/:name/access-keys',
    validate('json', createAccessKeySchema),
    async (context) => {
      const accessKey = await service.createAccessKey(
        context.req.param('name'),
        context.req.valid('json').description,
      );
      return context.json({ accessKey }, 201);
    },
  );
  routes.patch(
    '/users/:name/access-keys/:accessKeyId',
    validate('json', updateAccessKeySchema),
    async (context) => {
      await service.updateAccessKeyStatus(
        context.req.param('name'),
        context.req.param('accessKeyId'),
        context.req.valid('json').status,
      );
      return context.body(null, 204);
    },
  );
  routes.delete('/users/:name/access-keys/:accessKeyId', async (context) => {
    await service.deleteAccessKey(context.req.param('name'), context.req.param('accessKeyId'));
    return context.body(null, 204);
  });
  return routes;
}
