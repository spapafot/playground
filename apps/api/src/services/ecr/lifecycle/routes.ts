import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { policyTextSchema } from '../policy-text.js';
import type { LifecycleService } from './lifecycle-service.js';

const MAX_LIFECYCLE_POLICY_LENGTH = 30720;

const lifecyclePolicySchema = z.object({ policy: policyTextSchema(MAX_LIFECYCLE_POLICY_LENGTH) });

export function createLifecycleRoutes(service: LifecycleService) {
  return new Hono()
    .get('/repositories/:name/lifecycle-policy', async (context) =>
      context.json({ policy: await service.getLifecyclePolicy(context.req.param('name')) }),
    )
    .put(
      '/repositories/:name/lifecycle-policy',
      validate('json', lifecyclePolicySchema),
      async (context) => {
        await service.setLifecyclePolicy(
          context.req.param('name'),
          context.req.valid('json').policy,
        );
        return context.body(null, 204);
      },
    )
    .delete('/repositories/:name/lifecycle-policy', async (context) => {
      await service.deleteLifecyclePolicy(context.req.param('name'));
      return context.body(null, 204);
    })
    .get('/repositories/:name/lifecycle-policy/preview', async (context) =>
      context.json({ preview: await service.getLifecyclePreview(context.req.param('name')) }),
    )
    .post('/repositories/:name/lifecycle-policy/preview', async (context) => {
      await service.startLifecyclePreview(context.req.param('name'));
      return context.body(null, 204);
    });
}
