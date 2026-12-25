import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { CognitoContext } from '../cognito-context.js';
import { poolParamSchema } from '../cognito-params.js';
import {
  createCustomDomain,
  deleteCustomDomain,
  getCustomDomain,
  updateCustomDomain,
} from './custom-domain-service.js';

/** Cognito's rule for the length of a domain. */
const MAX_DOMAIN_LENGTH = 63;
/** Two labels at least: Cognito reads a name without a dot as a prefix domain. */
const DOMAIN_NAME_PATTERN =
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;
const CERTIFICATE_ARN_PATTERN = /^arn:[\w-]+:acm:us-east-1:\d{12}:certificate\/[\w-]+$/;

const managedLoginVersionSchema = z.union([z.literal(1), z.literal(2)]);
const certificateArnSchema = z
  .string()
  .regex(CERTIFICATE_ARN_PATTERN, 'Expected the ARN of an ACM certificate in us-east-1');

const createCustomDomainSchema = z.object({
  domain: z
    .string()
    .max(MAX_DOMAIN_LENGTH)
    .regex(DOMAIN_NAME_PATTERN, 'Expected a lowercase domain name, such as auth.example.com'),
  certificateArn: certificateArnSchema,
  managedLoginVersion: managedLoginVersionSchema,
});

const updateCustomDomainSchema = z
  .object({
    certificateArn: certificateArnSchema.optional(),
    managedLoginVersion: managedLoginVersionSchema.optional(),
  })
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    message: 'Send the certificate or the branding version',
  });

/** The pool's own domain with an ACM certificate, next to the prefix domain. */
export function createCustomDomainRoutes(context: CognitoContext): Hono {
  const path = '/user-pools/:poolId/custom-domain';
  const pool = validate('param', poolParamSchema);
  return new Hono()
    .get(path, pool, async (c) =>
      c.json({
        customDomain: await getCustomDomain(context.cognito(), c.req.valid('param').poolId),
      }),
    )
    .post(path, pool, validate('json', createCustomDomainSchema), async (c) => {
      const { poolId } = c.req.valid('param');
      const customDomain = await createCustomDomain(context.cognito(), poolId, c.req.valid('json'));
      return c.json({ customDomain }, 201);
    })
    .patch(path, pool, validate('json', updateCustomDomainSchema), async (c) => {
      const { poolId } = c.req.valid('param');
      return c.json({
        customDomain: await updateCustomDomain(context.cognito(), poolId, c.req.valid('json')),
      });
    })
    .delete(path, pool, async (c) => {
      await deleteCustomDomain(context.cognito(), c.req.valid('param').poolId);
      return c.body(null, 204);
    });
}
