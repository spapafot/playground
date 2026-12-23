import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { policyTextSchema } from '../policy-text.js';
import type { LifecycleService } from './lifecycle-service.js';

const MAX_LIFECYCLE_POLICY_LENGTH = 30720;

const policySchema = policyTextSchema(MAX_LIFECYCLE_POLICY_LENGTH);
/** What the page loaded, null for no policy: a change needs it to be the current policy. */
const loadedPolicySchema = policySchema.nullable();
const saveSchema = z.object({ policy: policySchema, loaded: loadedPolicySchema });
const deletionSchema = z.object({ loaded: loadedPolicySchema });

export function createLifecycleRoutes(service: LifecycleService) {
  return new Hono()
    .get('/repositories/:name/lifecycle-policy', async (context) =>
      context.json({ policy: await service.getLifecyclePolicy(context.req.param('name')) }),
    )
    .put('/repositories/:name/lifecycle-policy', validate('json', saveSchema), async (context) => {
      const { policy, loaded } = context.req.valid('json');
      await service.setLifecyclePolicy(context.req.param('name'), policy, loaded);
      return context.body(null, 204);
    })
    .delete(
      '/repositories/:name/lifecycle-policy',
      validate('json', deletionSchema),
      async (context) => {
        const { loaded } = context.req.valid('json');
        await service.deleteLifecyclePolicy(context.req.param('name'), loaded);
        return context.body(null, 204);
      },
    )
    .get('/repositories/:name/lifecycle-policy/preview', async (context) =>
      context.json({ preview: await service.getLifecyclePreview(context.req.param('name')) }),
    )
    .post('/repositories/:name/lifecycle-policy/preview', async (context) => {
      await service.startLifecyclePreview(context.req.param('name'));
      return context.body(null, 204);
    });
}
