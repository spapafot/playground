import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { MAX_STAGE_NAME_LENGTH, saveTagsSchema, tagsSchema } from '../common-schemas.js';
import { QUOTA_PERIODS, type UsagePlansService } from './usage-plans-service.js';

const MAX_NAME_LENGTH = 1024;
const MAX_DESCRIPTION_LENGTH = 1024;
/** API Gateway's account-level ceilings for a plan: 10,000 requests per second, 5,000 burst. */
const MAX_RATE_LIMIT = 10_000;
const MAX_BURST_LIMIT = 5_000;
const MAX_QUOTA_LIMIT = 2_147_483_647;

const name = z.string().trim().min(1, 'Enter a name').max(MAX_NAME_LENGTH);
const description = z.string().max(MAX_DESCRIPTION_LENGTH);
const apiStage = z.object({
  apiId: z.string().min(1, 'Choose an API'),
  stage: z.string().min(1, 'Choose a stage').max(MAX_STAGE_NAME_LENGTH),
});

const throttle = z.object({
  // API Gateway refuses limits of zero
  rateLimit: z.number().positive().max(MAX_RATE_LIMIT),
  burstLimit: z.number().int().positive().max(MAX_BURST_LIMIT),
});
const quota = z.object({
  limit: z.number().int().positive().max(MAX_QUOTA_LIMIT),
  period: z.enum(QUOTA_PERIODS),
});

/** Only the settings that change, also inside the limits. */
export const updateUsagePlanSchema = z.object({
  name: name.optional(),
  description: description.optional(),
  throttle: throttle.partial().nullable().optional(),
  quota: quota.partial().nullable().optional(),
  loaded: z.object({ throttle: z.boolean(), quota: z.boolean() }).partial().optional(),
});

export const createUsagePlanSchema = z.object({
  name,
  description,
  throttle: throttle.nullable(),
  quota: quota.nullable(),
  apiStages: z
    .array(apiStage)
    .refine(
      (stages) =>
        new Set(stages.map((stage) => `${stage.apiId}:${stage.stage}`)).size === stages.length,
      { message: 'Add each API stage once' },
    ),
  tags: tagsSchema.shape.tags,
});

const planParams = z.object({ usagePlanId: z.string().min(1) });
const planKeyParams = planParams.extend({ keyId: z.string().min(1) });
const keyIdSchema = z.object({ keyId: z.string().min(1, 'Choose an API key') });

/** Usage plans of REST APIs (/usage-plans), with their API stages and keys. */
export function createUsagePlanRoutes(service: UsagePlansService) {
  return new Hono()
    .get('/', async (context) => context.json({ usagePlans: await service.listUsagePlans() }))
    .post('/', validate('json', createUsagePlanSchema), async (context) => {
      const usagePlan = await service.createUsagePlan(context.req.valid('json'));
      return context.json({ usagePlan }, 201);
    })
    .get('/:usagePlanId', validate('param', planParams), async (context) =>
      context.json({
        usagePlan: await service.getUsagePlan(context.req.valid('param').usagePlanId),
      }),
    )
    .put(
      '/:usagePlanId',
      validate('param', planParams),
      validate('json', updateUsagePlanSchema),
      async (context) => {
        const usagePlan = await service.updateUsagePlan(
          context.req.valid('param').usagePlanId,
          context.req.valid('json'),
        );
        return context.json({ usagePlan });
      },
    )
    .delete('/:usagePlanId', validate('param', planParams), async (context) => {
      await service.deleteUsagePlan(context.req.valid('param').usagePlanId);
      return context.body(null, 204);
    })
    .post(
      '/:usagePlanId/api-stages',
      validate('param', planParams),
      validate('json', apiStage),
      async (context) => {
        const usagePlan = await service.addApiStage(
          context.req.valid('param').usagePlanId,
          context.req.valid('json'),
        );
        return context.json({ usagePlan }, 201);
      },
    )
    .delete(
      '/:usagePlanId/api-stages',
      validate('param', planParams),
      validate('query', apiStage),
      async (context) => {
        const usagePlan = await service.removeApiStage(
          context.req.valid('param').usagePlanId,
          context.req.valid('query'),
        );
        return context.json({ usagePlan });
      },
    )
    .get('/:usagePlanId/keys', validate('param', planParams), async (context) =>
      context.json({
        keys: await service.listUsagePlanKeys(context.req.valid('param').usagePlanId),
      }),
    )
    .post(
      '/:usagePlanId/keys',
      validate('param', planParams),
      validate('json', keyIdSchema),
      async (context) => {
        await service.addUsagePlanKey(
          context.req.valid('param').usagePlanId,
          context.req.valid('json').keyId,
        );
        return context.body(null, 204);
      },
    )
    .delete('/:usagePlanId/keys/:keyId', validate('param', planKeyParams), async (context) => {
      const { usagePlanId, keyId } = context.req.valid('param');
      await service.removeUsagePlanKey(usagePlanId, keyId);
      return context.body(null, 204);
    })
    .put(
      '/:usagePlanId/tags',
      validate('param', planParams),
      validate('json', saveTagsSchema),
      async (context) => {
        const { tags, loaded } = context.req.valid('json');
        await service.setUsagePlanTags(context.req.valid('param').usagePlanId, tags, loaded);
        return context.body(null, 204);
      },
    );
}

/** The usage plans an API key belongs to (/api-keys/:keyId/usage-plans). */
export function createKeyUsagePlanRoutes(service: UsagePlansService) {
  return new Hono().get('/', validate('param', keyIdSchema), async (context) =>
    context.json({
      usagePlans: await service.listKeyUsagePlans(context.req.valid('param').keyId),
    }),
  );
}
