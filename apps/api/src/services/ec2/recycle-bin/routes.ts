import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import { tagsBodySchema, tagsSchema } from '../load-balancers/load-balancing-schemas.js';
import { createRecycledResourcesService } from './recycled-resources-service.js';
import {
  createRetentionRulesService,
  RECYCLE_BIN_RESOURCE_TYPES,
} from './retention-rules-service.js';

const MAX_RETENTION_DAYS = 365;
const MAX_VOLUME_RETENTION_DAYS = 7;
const MIN_UNLOCK_DELAY_DAYS = 7;
const MAX_UNLOCK_DELAY_DAYS = 30;
const MAX_RESOURCE_TAGS = 50;
const MAX_EXCLUSION_TAGS = 5;
const MAX_TAG_KEY_LENGTH = 127;
const MAX_TAG_VALUE_LENGTH = 256;
const MAX_DESCRIPTION_LENGTH = 255;

const ruleParam = z.object({
  ruleId: z.string().regex(/^[0-9a-zA-Z]{11}$/, 'Expected a retention rule ID'),
});
const resourceTypeSchema = z.enum(RECYCLE_BIN_RESOURCE_TYPES);
const resourceTypeQuery = z.object({ resourceType: resourceTypeSchema });
const resourceParam = z.object({
  resourceType: resourceTypeSchema,
  resourceId: z.string().regex(/^(snap|ami|vol)-[0-9a-f]+$/, 'Expected a resource ID'),
});

const ruleTagSchema = z.object({
  key: z.string().min(1).max(MAX_TAG_KEY_LENGTH),
  value: z.string().max(MAX_TAG_VALUE_LENGTH).nullable().default(null),
});
const unlockDelaySchema = z.number().int().min(MIN_UNLOCK_DELAY_DAYS).max(MAX_UNLOCK_DELAY_DAYS);

const ruleSettingsSchema = z.object({
  name: z.string().max(MAX_TAG_VALUE_LENGTH).optional(),
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  retentionDays: z.number().int().min(1).max(MAX_RETENTION_DAYS),
  resourceTags: z.array(ruleTagSchema).max(MAX_RESOURCE_TAGS),
  excludeResourceTags: z.array(ruleTagSchema).max(MAX_EXCLUSION_TAGS),
});

/** A rule covers the resources with some tags, or every resource but those with some tags. */
function hasOneKindOfTags(rule: Partial<z.infer<typeof ruleSettingsSchema>>): boolean {
  return !rule.resourceTags?.length || !rule.excludeResourceTags?.length;
}
const ONE_KIND_OF_TAGS = {
  path: ['excludeResourceTags'],
  message: 'Exclusion tags are only for a rule that covers every resource',
};

const updateRuleSchema = ruleSettingsSchema.partial().refine(hasOneKindOfTags, ONE_KIND_OF_TAGS);

const createRuleSchema = ruleSettingsSchema
  .extend({
    resourceTags: ruleSettingsSchema.shape.resourceTags.default([]),
    excludeResourceTags: ruleSettingsSchema.shape.excludeResourceTags.default([]),
    resourceType: resourceTypeSchema,
    unlockDelayDays: unlockDelaySchema.optional(),
    tags: tagsSchema.default([]),
  })
  .refine(hasOneKindOfTags, ONE_KIND_OF_TAGS)
  .refine(
    (rule) => rule.resourceType !== 'EBS_VOLUME' || rule.retentionDays <= MAX_VOLUME_RETENTION_DAYS,
    {
      path: ['retentionDays'],
      message: `Volumes can be kept for up to ${MAX_VOLUME_RETENTION_DAYS} days`,
    },
  )
  .refine(
    (rule) =>
      rule.unlockDelayDays === undefined ||
      (rule.resourceTags.length === 0 && rule.excludeResourceTags.length === 0),
    {
      path: ['unlockDelayDays'],
      message: 'Only a rule that covers every resource, without exclusions, can be locked',
    },
  );

/** The Recycle Bin: the retention rules, and the deleted resources that they keep. */
export function createRecycleBinRoutes(context: Pick<Ec2Context, 'ec2' | 'rbin'>) {
  const rules = createRetentionRulesService(context);
  const resources = createRecycledResourcesService(context);
  return new Hono()
    .get('/rules', async (c) => c.json({ rules: await rules.listRules() }))
    .post('/rules', validate('json', createRuleSchema), async (c) =>
      c.json({ rule: { ruleId: await rules.createRule(c.req.valid('json')) } }, 201),
    )
    .get('/rules/:ruleId', validate('param', ruleParam), async (c) =>
      c.json({ rule: await rules.getRule(c.req.valid('param').ruleId) }),
    )
    .patch(
      '/rules/:ruleId',
      validate('param', ruleParam),
      validate('json', updateRuleSchema),
      async (c) => {
        await rules.updateRule(c.req.valid('param').ruleId, c.req.valid('json'));
        return c.body(null, 204);
      },
    )
    .delete('/rules/:ruleId', validate('param', ruleParam), async (c) => {
      await rules.deleteRule(c.req.valid('param').ruleId);
      return c.body(null, 204);
    })
    .put(
      '/rules/:ruleId/lock',
      validate('param', ruleParam),
      validate('json', z.object({ unlockDelayDays: unlockDelaySchema })),
      async (c) => {
        await rules.lockRule(c.req.valid('param').ruleId, c.req.valid('json').unlockDelayDays);
        return c.body(null, 204);
      },
    )
    .delete('/rules/:ruleId/lock', validate('param', ruleParam), async (c) => {
      await rules.unlockRule(c.req.valid('param').ruleId);
      return c.body(null, 204);
    })
    .put(
      '/rules/:ruleId/tags',
      validate('param', ruleParam),
      validate('json', tagsBodySchema),
      async (c) => {
        await rules.setTags(c.req.valid('param').ruleId, c.req.valid('json').tags);
        return c.body(null, 204);
      },
    )
    .get('/resources', validate('query', resourceTypeQuery), async (c) =>
      c.json({ resources: await resources.listResources(c.req.valid('query').resourceType) }),
    )
    .post(
      '/resources/:resourceType/:resourceId/restore',
      validate('param', resourceParam),
      async (c) => {
        const { resourceType, resourceId } = c.req.valid('param');
        await resources.restoreResource(resourceType, resourceId);
        return c.body(null, 204);
      },
    );
}
