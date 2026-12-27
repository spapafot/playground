import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { BedrockContext } from '../bedrock-context.js';
import { addAnnotation, deleteAnnotation, getAnnotations } from './policy-annotations-service.js';

const HTTP_NO_CONTENT = 204;
const MAX_TEXT_LENGTH = 1024;

const textSchema = z.string().min(1).max(MAX_TEXT_LENGTH);
const newAnnotationSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('addRuleFromNaturalLanguage'), naturalLanguage: textSchema }),
  z.object({
    type: z.literal('updateFromRulesFeedback'),
    feedback: textSchema,
    ruleIds: z.array(z.string().min(1)),
  }),
]);
const positionSchema = z.object({ position: z.coerce.number().int().min(0) });
const deleteQuerySchema = z.object({ hash: z.string().min(1) });

/** The annotations of a policy build. */
export function createPolicyAnnotationsRoutes(context: BedrockContext) {
  const routes = new Hono();
  const annotationsPath =
    '/automated-reasoning-policies/:id/build-workflows/:workflowId/annotations';

  routes.get(annotationsPath, async (c) =>
    c.json({
      annotationSet: await getAnnotations(context, {
        policyId: c.req.param('id'),
        buildWorkflowId: c.req.param('workflowId'),
      }),
    }),
  );

  routes.post(annotationsPath, validate('json', newAnnotationSchema), async (c) => {
    await addAnnotation(
      context,
      { policyId: c.req.param('id'), buildWorkflowId: c.req.param('workflowId') },
      c.req.valid('json'),
    );
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.delete(
    `${annotationsPath}/:position`,
    validate('param', positionSchema),
    validate('query', deleteQuerySchema),
    async (c) => {
      await deleteAnnotation(
        context,
        { policyId: c.req.param('id'), buildWorkflowId: c.req.param('workflowId') },
        c.req.valid('param').position,
        c.req.valid('query').hash,
      );
      return c.body(null, HTTP_NO_CONTENT);
    },
  );

  return routes;
}
