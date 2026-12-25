import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { CognitoContext } from '../cognito-context.js';
import { poolParamSchema } from '../cognito-params.js';
import {
  LAMBDA_TRIGGERS,
  removeLambdaTrigger,
  setLambdaTrigger,
  TRIGGER_EVENT_VERSIONS,
} from './lambda-triggers-service.js';

const MAX_ARN_LENGTH = 2048;
// Cognito's own pattern for a trigger's function ARN
const LAMBDA_ARN_PATTERN =
  /^arn:[\w+=/,.@-]+:[\w+=/,.@-]+:([\w+=/,.@-]*)?:[0-9]+:[\w+=/,.@-]+(:[\w+=/,.@-]+)?(:[\w+=/,.@-]+)?$/;

const KMS_ARN_PATTERN = /^arn:[\w-]+:kms:[\w-]+:\d{12}:(key|alias)\/[\w/-]+$/;

const triggerParamSchema = poolParamSchema.extend({ trigger: z.enum(LAMBDA_TRIGGERS) });

const attachmentSchema = z.object({
  lambdaArn: z.string().max(MAX_ARN_LENGTH).regex(LAMBDA_ARN_PATTERN, 'Expected a Lambda ARN'),
  lambdaVersion: z.enum(TRIGGER_EVENT_VERSIONS).optional(),
  kmsKeyArn: z
    .string()
    .max(MAX_ARN_LENGTH)
    .regex(KMS_ARN_PATTERN, 'Expected a KMS key ARN')
    .optional(),
  // The trigger as the form was opened with it, empty for a new one
  loaded: z
    .array(
      z.object({
        trigger: z.string(),
        lambdaArn: z.string(),
        lambdaVersion: z.string().nullable(),
      }),
    )
    .optional(),
  // The pool's key for the custom senders at that time, null for none
  loadedKmsKeyArn: z.string().nullable().optional(),
});

/**
 * Lambda triggers, one LambdaConfig member at a time. The pool detail
 * (GET /user-pools/:poolId) lists them under lambdaTriggers.
 */
export function createLambdaTriggerRoutes(context: CognitoContext): Hono {
  const triggerPath = '/user-pools/:poolId/lambda-triggers/:trigger';
  return new Hono()
    .put(
      triggerPath,
      validate('param', triggerParamSchema),
      validate('json', attachmentSchema),
      async (c) => {
        const { poolId, trigger } = c.req.valid('param');
        const { loaded, loadedKmsKeyArn, ...attachment } = c.req.valid('json');
        await setLambdaTrigger(context, poolId, trigger, attachment, { loaded, loadedKmsKeyArn });
        return c.body(null, 204);
      },
    )
    .delete(triggerPath, validate('param', triggerParamSchema), async (c) => {
      const { poolId, trigger } = c.req.valid('param');
      await removeLambdaTrigger(context.cognito(), poolId, trigger);
      return c.body(null, 204);
    });
}
