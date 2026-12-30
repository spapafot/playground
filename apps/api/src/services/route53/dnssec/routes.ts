import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { DnssecService } from './dnssec-service.js';

const NO_CONTENT = 204;
const CREATED = 201;
/** The rule of Route 53, which answers a name that is too short with an XML error. */
const KEY_NAME_PATTERN = /^[a-zA-Z0-9_]{3,128}$/;

const newKeySchema = z.object({
  name: z.string().regex(KEY_NAME_PATTERN, {
    message: 'Enter 3 to 128 letters, numbers and underscores as the name of the KSK.',
  }),
  kmsKey: z.union([
    z.strictObject({ arn: z.string().min(1) }),
    z.strictObject({ newAlias: z.string().regex(/^[a-zA-Z0-9/_-]{1,250}$/) }),
  ]),
});

export function createDnssecRoutes(dnssec: DnssecService) {
  return new Hono()
    .get('/hosted-zones/:hostedZoneId/dnssec', async (context) =>
      context.json({ dnssec: await dnssec.getDnssec(context.req.param('hostedZoneId')) }),
    )
    .post(
      '/hosted-zones/:hostedZoneId/dnssec/enable',
      validate('json', z.object({ newKey: newKeySchema.nullable() })),
      async (context) => {
        const { newKey } = context.req.valid('json');
        await dnssec.enableSigning(context.req.param('hostedZoneId'), newKey);
        return context.body(null, NO_CONTENT);
      },
    )
    .post('/hosted-zones/:hostedZoneId/dnssec/disable', async (context) => {
      await dnssec.disableSigning(context.req.param('hostedZoneId'));
      return context.body(null, NO_CONTENT);
    })
    .post(
      '/hosted-zones/:hostedZoneId/key-signing-keys',
      validate('json', newKeySchema.extend({ isActive: z.boolean() })),
      async (context) => {
        const { hostedZoneId } = context.req.param();
        const keySigningKey = await dnssec.createKey(hostedZoneId, context.req.valid('json'));
        return context.json({ keySigningKey }, CREATED);
      },
    )
    .put(
      '/hosted-zones/:hostedZoneId/key-signing-keys/:name/status',
      validate('json', z.object({ isActive: z.boolean() })),
      async (context) => {
        const { hostedZoneId, name } = context.req.param();
        await dnssec.changeKeyStatus(hostedZoneId, name, context.req.valid('json').isActive);
        return context.body(null, NO_CONTENT);
      },
    )
    .delete('/hosted-zones/:hostedZoneId/key-signing-keys/:name', async (context) => {
      const { hostedZoneId, name } = context.req.param();
      await dnssec.deleteKey(hostedZoneId, name);
      return context.body(null, NO_CONTENT);
    });
}
