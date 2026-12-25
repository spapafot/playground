import { z } from 'zod';

// AWS's limits: an app ID is "d" and up to 19 lowercase letters and digits, a branch name has up
// to 255 characters
const APP_ID_PATTERN = /^d[a-z0-9]{1,19}$/;
const MAX_BRANCH_NAME_LENGTH = 255;
const MAX_DOMAIN_NAME_LENGTH = 253;
const MAX_EMAIL_LENGTH = 254;
// The rule of the forms and of Amazon SNS. Zod's own is narrower: it refuses "a&b@example.com"
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The pattern the emulator checks a domain name against (CreateDomainAssociation). */
export const DOMAIN_NAME_PATTERN =
  /^(((?!-)[A-Za-z0-9-]{0,62}[A-Za-z0-9])\.)+((?!-)[A-Za-z0-9-]{1,62}[A-Za-z0-9])(\.)?$/;

export const appIdSchema = z
  .string()
  .regex(APP_ID_PATTERN, 'Enter an Amplify app ID, such as d1a2b3c4d5e6f7');

export const branchNameSchema = z.string().min(1).max(MAX_BRANCH_NAME_LENGTH);

export const domainNameSchema = z
  .string()
  .max(MAX_DOMAIN_NAME_LENGTH)
  .regex(DOMAIN_NAME_PATTERN, 'Enter a domain name, such as example.com');

export const emailSchema = z
  .string()
  .max(MAX_EMAIL_LENGTH)
  .regex(EMAIL_PATTERN, 'Enter a valid email address.');

export const appParamsSchema = z.object({ appId: appIdSchema });

/** Branch names may hold "/"; they arrive URL-encoded and Hono decodes them. */
export const branchParamsSchema = appParamsSchema.extend({ branch: branchNameSchema });

export const domainParamsSchema = appParamsSchema.extend({ domainName: domainNameSchema });
