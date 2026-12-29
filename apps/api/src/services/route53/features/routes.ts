import { ChangeGuardrailName } from '@aws-sdk/client-route-53';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { recordTypeSchema } from '../records/record-schemas.js';
import type { FeaturesService } from './features-service.js';
import type { ProtectionsService } from './protections-service.js';

const NO_CONTENT = 204;
const MAX_NAME_LENGTH = 1024;
const MAX_COMMENT_LENGTH = 256;

const protectionKeySchema = z.object({
  recordName: z.string().min(1).max(MAX_NAME_LENGTH),
  recordType: recordTypeSchema,
});
const protectionSchema = protectionKeySchema.extend({
  comment: z.string().max(MAX_COMMENT_LENGTH).nullable().default(null),
});

export function createFeatureRoutes(features: FeaturesService, protections: ProtectionsService) {
  return new Hono()
    .put(
      '/hosted-zones/:hostedZoneId/tier',
      validate('json', z.object({ tier: z.enum(['STANDARD', 'ADVANCED']) })),
      async (context) => {
        const { tier } = context.req.valid('json');
        await features.changeTier(context.req.param('hostedZoneId'), tier);
        return context.body(null, NO_CONTENT);
      },
    )
    .put(
      '/hosted-zones/:hostedZoneId/guardrails',
      validate(
        'json',
        z.object({
          guardrails: z.partialRecord(z.enum(ChangeGuardrailName), z.enum(['ENABLED', 'DISABLED'])),
        }),
      ),
      async (context) => {
        const { guardrails } = context.req.valid('json');
        await features.saveGuardrails(context.req.param('hostedZoneId'), guardrails);
        return context.body(null, NO_CONTENT);
      },
    )
    .put(
      '/hosted-zones/:hostedZoneId/accelerated-recovery',
      validate('json', z.object({ isEnabled: z.boolean() })),
      async (context) => {
        const { isEnabled } = context.req.valid('json');
        await features.setAcceleratedRecovery(context.req.param('hostedZoneId'), isEnabled);
        return context.body(null, NO_CONTENT);
      },
    )
    .get('/hosted-zones/:hostedZoneId/change-batches', async (context) =>
      context.json({
        changeBatches: await features.listChangeBatches(context.req.param('hostedZoneId')),
      }),
    )
    .get('/hosted-zones/:hostedZoneId/record-changes', async (context) =>
      context.json({
        recordChanges: await features.listRecordChanges(context.req.param('hostedZoneId')),
      }),
    )
    .get('/hosted-zones/:hostedZoneId/record-protections', async (context) =>
      context.json({
        protections: await protections.listProtections(context.req.param('hostedZoneId')),
      }),
    )
    .post(
      '/hosted-zones/:hostedZoneId/record-protections',
      validate('json', z.object({ protections: z.array(protectionSchema).min(1) })),
      async (context) => {
        await protections.addProtections(
          context.req.param('hostedZoneId'),
          context.req.valid('json').protections,
        );
        return context.body(null, NO_CONTENT);
      },
    )
    .post(
      '/hosted-zones/:hostedZoneId/record-protections/delete',
      validate('json', z.object({ protections: z.array(protectionKeySchema).min(1) })),
      async (context) => {
        await protections.removeProtections(
          context.req.param('hostedZoneId'),
          context.req.valid('json').protections,
        );
        return context.body(null, NO_CONTENT);
      },
    );
}
