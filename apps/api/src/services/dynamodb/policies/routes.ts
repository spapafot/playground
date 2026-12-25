import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { PoliciesService } from './policies-service.js';

// DynamoDB's limit for one resource-based policy
const MAX_POLICY_BYTES = 20 * 1024;

export const policyDocumentSchema = z
  .string()
  .min(1)
  .refine((text) => Buffer.byteLength(text) <= MAX_POLICY_BYTES, {
    message: 'A resource-based policy can be at most 20 KB',
  })
  .refine(
    (text) => {
      try {
        const parsed: unknown = JSON.parse(text);
        return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed);
      } catch {
        return false;
      }
    },
    { message: 'The policy must be a JSON object' },
  );

const putPolicySchema = z.object({
  policy: policyDocumentSchema,
  /** The policy that the page was opened with, as the GET route answered it. */
  loaded: z.object({ policy: z.string().nullable(), revisionId: z.string().nullable() }).optional(),
});

/** The table's resource-based policy (/tables/:name/policy). */
export function createPoliciesRoutes(service: PoliciesService): Hono {
  return new Hono()
    .get('/tables/:name/policy', async (context) =>
      context.json(await service.getPolicy(context.req.param('name'))),
    )
    .put('/tables/:name/policy', validate('json', putPolicySchema), async (context) => {
      const { policy, loaded } = context.req.valid('json');
      await service.putPolicy(context.req.param('name'), policy, loaded);
      return context.body(null, 204);
    })
    .delete('/tables/:name/policy', async (context) => {
      await service.deletePolicy(context.req.param('name'));
      return context.body(null, 204);
    });
}
