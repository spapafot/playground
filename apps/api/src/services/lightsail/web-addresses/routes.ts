import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { LightsailContext } from '../lightsail-context.js';
import { resourceNameSchema } from '../lightsail-schemas.js';
import { webAddressNameSchema } from './web-address-name.js';
import {
  attachWebAddress,
  checkWebAddress,
  createWebAddress,
  deleteWebAddress,
  detachWebAddress,
  listWebAddresses,
  transferWebAddress,
} from './web-addresses-service.js';

const nameParamSchema = z.object({ name: webAddressNameSchema });

const createWebAddressSchema = z.object({
  name: webAddressNameSchema,
  needsParent: z.boolean().default(false),
});

const loadedAttachmentSchema = z.object({ resourceArn: z.string().nullable() });

const attachWebAddressSchema = z.object({ distributionName: resourceNameSchema });

const transferWebAddressSchema = attachWebAddressSchema.extend({
  loaded: loadedAttachmentSchema.optional(),
});

const detachWebAddressSchema = z.object({ loaded: loadedAttachmentSchema.optional() });

/** Lightsail web addresses: names under amazonlightsail.com that point to a distribution. */
export function createWebAddressesRoutes(context: LightsailContext): Hono {
  return new Hono()
    .get('/web-addresses', async (c) => c.json({ webAddresses: await listWebAddresses(context) }))
    .post('/web-addresses', validate('json', createWebAddressSchema), async (c) =>
      c.json({ webAddress: await createWebAddress(context, c.req.valid('json')) }, 201),
    )
    .get('/web-addresses/:name/availability', validate('param', nameParamSchema), async (c) =>
      c.json({ availability: await checkWebAddress(context, c.req.valid('param').name) }),
    )
    .delete('/web-addresses/:name', async (c) => {
      await deleteWebAddress(context, c.req.param('name'));
      return c.body(null, 204);
    })
    .post('/web-addresses/:name/attach', validate('json', attachWebAddressSchema), async (c) => {
      const { distributionName } = c.req.valid('json');
      await attachWebAddress(context, c.req.param('name'), distributionName);
      return c.body(null, 204);
    })
    .post(
      '/web-addresses/:name/transfer',
      validate('json', transferWebAddressSchema),
      async (c) => {
        await transferWebAddress(context, c.req.param('name'), c.req.valid('json'));
        return c.body(null, 204);
      },
    )
    .post('/web-addresses/:name/detach', validate('json', detachWebAddressSchema), async (c) => {
      await detachWebAddress(context, c.req.param('name'), c.req.valid('json').loaded);
      return c.body(null, 204);
    });
}
