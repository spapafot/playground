import { GrantOperation } from '@aws-sdk/client-kms';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { GrantsService } from './grants-service.js';

// AWS's limits: a grant name of 1-256 characters, principals of up to 256 characters
const MAX_GRANT_NAME_LENGTH = 256;
const GRANT_NAME_PATTERN = /^[a-zA-Z0-9:/_-]+$/;
const MAX_PRINCIPAL_LENGTH = 256;
// KMS takes IAM and STS principal ARNs in a grant; the emulator refuses service principals
const PRINCIPAL_ARN_PATTERN = /^arn:aws:(iam|sts)::\d{12}:\S+$/;
const MAX_CONTEXT_PAIRS = 50;
const MAX_CONTEXT_TEXT_LENGTH = 384;
// A grant ID is a 64-character hex string
const GRANT_ID_PATTERN = /^[a-f0-9]{1,128}$/;

const principalArn = z
  .string()
  .max(MAX_PRINCIPAL_LENGTH)
  .regex(PRINCIPAL_ARN_PATTERN, 'Enter the ARN of an IAM user, an IAM role or an AWS account.');

const encryptionContext = z
  .record(
    z.string().min(1, 'Enter a key.').max(MAX_CONTEXT_TEXT_LENGTH),
    z.string().max(MAX_CONTEXT_TEXT_LENGTH),
  )
  .refine((context) => Object.keys(context).length <= MAX_CONTEXT_PAIRS, {
    message: `Add at most ${MAX_CONTEXT_PAIRS} encryption context pairs.`,
  });

const createGrantSchema = z.object({
  granteePrincipal: principalArn,
  retiringPrincipal: principalArn.optional(),
  operations: z
    .array(z.enum(Object.values(GrantOperation) as [GrantOperation, ...GrantOperation[]]))
    .min(1, 'Choose at least one operation.'),
  name: z
    .string()
    .max(MAX_GRANT_NAME_LENGTH)
    .regex(GRANT_NAME_PATTERN, 'Use only letters, numbers, colons (:), slashes (/), _ and -.')
    .optional(),
  encryptionContextEquals: encryptionContext.optional(),
  encryptionContextSubset: encryptionContext.optional(),
});

const grantParamSchema = z.object({
  keyId: z.string().min(1),
  grantId: z.string().regex(GRANT_ID_PATTERN, 'Invalid grant ID.'),
});

export function createGrantsRoutes(service: GrantsService) {
  return new Hono()
    .get('/keys/:keyId/grants', async (context) =>
      context.json({ grants: await service.listGrants(context.req.param('keyId')) }),
    )
    .post('/keys/:keyId/grants', validate('json', createGrantSchema), async (context) => {
      const grant = await service.createGrant(
        context.req.param('keyId'),
        context.req.valid('json'),
      );
      return context.json({ grant }, 201);
    })
    .post(
      '/keys/:keyId/grants/:grantId/retire',
      validate('param', grantParamSchema),
      async (context) => {
        const { keyId, grantId } = context.req.valid('param');
        await service.retireGrant(keyId, grantId);
        return context.body(null, 204);
      },
    )
    .delete(
      '/keys/:keyId/grants/:grantId',
      validate('param', grantParamSchema),
      async (context) => {
        const { keyId, grantId } = context.req.valid('param');
        await service.revokeGrant(keyId, grantId);
        return context.body(null, 204);
      },
    );
}
