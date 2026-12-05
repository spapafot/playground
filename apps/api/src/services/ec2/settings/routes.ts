import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import {
  BURSTABLE_FAMILIES,
  CPU_CREDIT_OPTIONS,
  ENABLED_STATES,
  HTTP_TOKENS_STATES,
  SNAPSHOT_BLOCK_STATES,
  createSettingsService,
} from './settings-service.js';

// The IMDS response hop limit EC2 accepts
const MIN_HOP_LIMIT = 1;
const MAX_HOP_LIMIT = 64;
const HTTP_NO_CONTENT = 204;

const enabledSchema = z.object({ enabled: z.boolean() });
const imageBlockSchema = z.object({ blocked: z.boolean() });
const snapshotBlockSchema = z.object({ state: z.enum(SNAPSHOT_BLOCK_STATES) });

// null is "No preference"
const metadataDefaultsSchema = z.object({
  httpEndpoint: z.enum(ENABLED_STATES).nullable(),
  httpTokens: z.enum(HTTP_TOKENS_STATES).nullable(),
  httpTokensEnforced: z.enum(ENABLED_STATES).nullable(),
  httpPutResponseHopLimit: z.number().int().min(MIN_HOP_LIMIT).max(MAX_HOP_LIMIT).nullable(),
  instanceMetadataTags: z.enum(ENABLED_STATES).nullable(),
});

const familyParam = z.object({ instanceFamily: z.enum(BURSTABLE_FAMILIES) });
const creditSchema = z.object({ cpuCredits: z.enum(CPU_CREDIT_OPTIONS) });

/** Mounted at /api/ec2/settings: the account-wide EC2 settings of the Region. */
export function createSettingsRoutes(clients: Ec2Context) {
  const service = createSettingsService(clients.ec2);
  return new Hono()
    .get('/data-protection', async (context) =>
      context.json({ dataProtection: await service.getDataProtection() }),
    )
    .put('/ebs-encryption', validate('json', enabledSchema), async (context) => {
      await service.setEbsEncryptionByDefault(context.req.valid('json').enabled);
      return context.body(null, HTTP_NO_CONTENT);
    })
    .put('/image-block-public-access', validate('json', imageBlockSchema), async (context) => {
      await service.setImageBlockPublicAccess(context.req.valid('json').blocked);
      return context.body(null, HTTP_NO_CONTENT);
    })
    .put(
      '/snapshot-block-public-access',
      validate('json', snapshotBlockSchema),
      async (context) => {
        await service.setSnapshotBlockPublicAccess(context.req.valid('json').state);
        return context.body(null, HTTP_NO_CONTENT);
      },
    )
    .put(
      '/instance-metadata-defaults',
      validate('json', metadataDefaultsSchema),
      async (context) => {
        await service.setInstanceMetadataDefaults(context.req.valid('json'));
        return context.body(null, HTTP_NO_CONTENT);
      },
    )
    .get('/serial-console', async (context) =>
      context.json({ serialConsoleAccess: { enabled: await service.getSerialConsoleAccess() } }),
    )
    .put('/serial-console', validate('json', enabledSchema), async (context) => {
      await service.setSerialConsoleAccess(context.req.valid('json').enabled);
      return context.body(null, HTTP_NO_CONTENT);
    })
    .get('/zones', async (context) => context.json({ zones: await service.listZones() }))
    .get('/credit-specifications', async (context) =>
      context.json({ creditSpecifications: await service.listCreditSpecifications() }),
    )
    .put(
      '/credit-specifications/:instanceFamily',
      validate('param', familyParam),
      validate('json', creditSchema),
      async (context) => {
        await service.setCreditSpecification(
          context.req.valid('param').instanceFamily,
          context.req.valid('json').cpuCredits,
        );
        return context.body(null, HTTP_NO_CONTENT);
      },
    );
}
