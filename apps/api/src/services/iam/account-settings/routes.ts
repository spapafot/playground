import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { IamContext } from '../iam-context.js';
import {
  deleteAccountAlias,
  deletePasswordPolicy,
  getAccountAlias,
  getPasswordPolicy,
  getStsSettings,
  setAccountAlias,
  setStsSettings,
  updatePasswordPolicy,
} from './account-settings-service.js';

const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 128;
const MAX_PASSWORD_AGE_DAYS = 1095;
const MAX_REMEMBERED_PASSWORDS = 24;
/** 3 to 63 lowercase letters, digits and single hyphens, not at either end. */
const ACCOUNT_ALIAS_PATTERN = /^[a-z0-9](?:[a-z0-9]|-(?!-)){1,61}[a-z0-9]$/;

const accountAliasSchema = z.object({
  alias: z
    .string()
    .regex(
      ACCOUNT_ALIAS_PATTERN,
      'Use 3 to 63 lowercase letters, numbers and hyphens, not at the start or end',
    ),
});

const passwordPolicySchema = z.object({
  minimumPasswordLength: z.number().int().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH),
  requireUppercaseCharacters: z.boolean(),
  requireLowercaseCharacters: z.boolean(),
  requireNumbers: z.boolean(),
  requireSymbols: z.boolean(),
  maxPasswordAge: z.number().int().min(1).max(MAX_PASSWORD_AGE_DAYS).nullable(),
  hardExpiry: z.boolean(),
  allowUsersToChangePassword: z.boolean(),
  passwordReusePrevention: z.number().int().min(1).max(MAX_REMEMBERED_PASSWORDS).nullable(),
});

const updatePasswordPolicySchema = passwordPolicySchema.extend({
  /** The policy that the page was opened with, null for the IAM default. */
  loaded: z
    .object({
      minimumPasswordLength: z.number(),
      requireUppercaseCharacters: z.boolean(),
      requireLowercaseCharacters: z.boolean(),
      requireNumbers: z.boolean(),
      requireSymbols: z.boolean(),
      maxPasswordAge: z.number().nullable(),
      hardExpiry: z.boolean(),
      allowUsersToChangePassword: z.boolean(),
      passwordReusePrevention: z.number().nullable(),
    })
    .nullable()
    .optional(),
});

const stsSettingsSchema = z.object({
  globalEndpointTokenVersion: z.enum(['v1Token', 'v2Token']),
});

export function createAccountSettingsRoutes(context: IamContext): Hono {
  const routes = new Hono();
  routes.get('/account-alias', async (c) => c.json({ alias: await getAccountAlias(context) }));
  routes.put('/account-alias', validate('json', accountAliasSchema), async (c) => {
    await setAccountAlias(context, c.req.valid('json').alias);
    return c.body(null, 204);
  });
  routes.delete('/account-alias', async (c) => {
    await deleteAccountAlias(context);
    return c.body(null, 204);
  });
  routes.get('/password-policy', async (c) =>
    c.json({ passwordPolicy: await getPasswordPolicy(context) }),
  );
  routes.put('/password-policy', validate('json', updatePasswordPolicySchema), async (c) => {
    const { loaded, ...policy } = c.req.valid('json');
    await updatePasswordPolicy(context, policy, loaded);
    return c.body(null, 204);
  });
  routes.delete('/password-policy', async (c) => {
    await deletePasswordPolicy(context);
    return c.body(null, 204);
  });
  routes.get('/sts-settings', async (c) => c.json({ stsSettings: await getStsSettings(context) }));
  routes.put('/sts-settings', validate('json', stsSettingsSchema), async (c) => {
    await setStsSettings(context, c.req.valid('json'));
    return c.body(null, 204);
  });
  return routes;
}
