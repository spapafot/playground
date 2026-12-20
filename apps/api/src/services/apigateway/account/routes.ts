import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { AccountService } from './account-service.js';

const ROLE_ARN_PATTERN = /^arn:aws[a-z-]*:iam::\d{12}:role\/[\w+=,.@/-]+$/;
/** IAM's own rule for role names. */
const ROLE_NAME_PATTERN = /^[\w+=,.@-]{1,64}$/;

export const cloudWatchRoleSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('existing'),
    roleArn: z
      .string()
      .regex(ROLE_ARN_PATTERN, 'Enter an IAM role ARN (arn:aws:iam::...:role/...)'),
  }),
  z.object({
    mode: z.literal('new'),
    roleName: z
      .string()
      .regex(ROLE_NAME_PATTERN, 'Use up to 64 letters, numbers and the characters + = , . @ _ -'),
  }),
  z.object({ mode: z.literal('none') }),
]);

/** The account settings and the roles the CloudWatch Logs role can be chosen from. */
export function createAccountRoutes(service: AccountService) {
  return new Hono()
    .get('/account', async (context) => context.json({ account: await service.getAccount() }))
    .put('/account/cloudwatch-role', validate('json', cloudWatchRoleSchema), async (context) => {
      const account = await service.updateCloudWatchRole(context.req.valid('json'));
      return context.json({ account });
    })
    .get('/service-roles', async (context) => context.json({ roles: await service.listRoles() }));
}
