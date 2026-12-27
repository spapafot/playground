import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { CognitoContext } from '../cognito-context.js';
import { poolParamSchema } from '../cognito-params.js';
import {
  APPLICATION_TYPES,
  findSetupProblems,
  generateSetupNames,
  SIGN_IN_IDENTIFIERS,
  STANDARD_ATTRIBUTES,
} from './pool-setup.js';
import { deleteUserPool } from './delete-user-pool.js';
import {
  getProvisionedLimit,
  listUserPools,
  listUserPoolTags,
  PROVISIONED_LIMIT_CATEGORIES,
  renameUserPool,
  setDeletionProtection,
  setFeaturePlan,
  setUserPoolTags,
  setUpApplication,
} from './pools-service.js';

const HTTP_CREATED = 201;
const MAX_NAME_LENGTH = 128;
/** PoolName and ClientName share this pattern in AWS and the emulator. */
const NAME_PATTERN = /^[\w\s+=,.@-]+$/;
const NAME_PATTERN_MESSAGE =
  'Names may only contain alphanumeric characters, spaces, and the following special characters: + = , . @ -';
const MAX_RETURN_URL_LENGTH = 1024;
/** A scheme, then "://": https://example.com, http://localhost, myapp://example. */
const URL_WITH_SCHEME = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/\S+$/;
const MAX_TAG_COUNT = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;

const nameSchema = z.string().min(1).max(MAX_NAME_LENGTH).regex(NAME_PATTERN, NAME_PATTERN_MESSAGE);

const returnUrlSchema = z
  .string()
  .max(MAX_RETURN_URL_LENGTH)
  .regex(URL_WITH_SCHEME, 'Enter a URL such as https://example.com/callback')
  .refine((url) => !url.includes('#'), 'Must not contain a fragment.');

const setupSchema = z
  .object({
    applicationType: z.enum(APPLICATION_TYPES),
    applicationName: nameSchema,
    signInIdentifiers: z.array(z.enum(SIGN_IN_IDENTIFIERS)),
    selfRegistration: z.boolean(),
    requiredAttributes: z.array(z.enum(STANDARD_ATTRIBUTES)),
    returnUrl: returnUrlSchema.optional(),
  })
  .superRefine((input, context) => {
    for (const problem of findSetupProblems(input)) {
      context.addIssue({ code: 'custom', path: [problem.field], message: problem.message });
    }
  });

const renameSchema = z.object({ name: nameSchema });
/** The domains that the user agreed to delete with the pool, one parameter for each. */
const deleteQuerySchema = z.object({
  domain: z.union([z.string().transform((domain) => [domain]), z.array(z.string())]).default([]),
});
const featurePlanSchema = z.object({ tier: z.enum(['ESSENTIALS', 'PLUS']) });
const deletionProtectionSchema = z.object({
  deletionProtection: z.enum(['ACTIVE', 'INACTIVE']),
});
const tagsSchema = z.object({
  tags: z
    .record(z.string().min(1).max(MAX_TAG_KEY_LENGTH), z.string().max(MAX_TAG_VALUE_LENGTH))
    .refine((tags) => Object.keys(tags).length <= MAX_TAG_COUNT, {
      message: `A user pool can have at most ${MAX_TAG_COUNT} tags`,
    }),
  // The tags that the form was opened with
  loaded: z.record(z.string(), z.string()).optional(),
});
const categoryParamSchema = z.object({ category: z.enum(PROVISIONED_LIMIT_CATEGORIES) });

/**
 * The user pools list, the setup wizard, the overview (rename, delete), provisioned limits, the
 * feature plan, tags and user pool security. Paths are absolute under /api/cognito.
 */
export function createPoolsRoutes(context: CognitoContext): Hono {
  return new Hono()
    .get('/user-pools', async (c) => c.json({ userPools: await listUserPools(context.cognito()) }))
    .post('/user-pools/setup', validate('json', setupSchema), async (c) => {
      const result = await setUpApplication(
        context.cognito(),
        c.req.valid('json'),
        generateSetupNames(),
      );
      return c.json(result, HTTP_CREATED);
    })
    .delete(
      '/user-pools/:poolId',
      validate('param', poolParamSchema),
      validate('query', deleteQuerySchema),
      async (c) => {
        const { poolId } = c.req.valid('param');
        const { domain } = c.req.valid('query');
        await deleteUserPool(context.cognito(), context.wafv2(), poolId, domain);
        return c.body(null, 204);
      },
    )
    .patch(
      '/user-pools/:poolId/name',
      validate('param', poolParamSchema),
      validate('json', renameSchema),
      async (c) => {
        await renameUserPool(
          context.cognito(),
          c.req.valid('param').poolId,
          c.req.valid('json').name,
        );
        return c.body(null, 204);
      },
    )
    .put(
      '/user-pools/:poolId/feature-plan',
      validate('param', poolParamSchema),
      validate('json', featurePlanSchema),
      async (c) => {
        await setFeaturePlan(
          context.cognito(),
          c.req.valid('param').poolId,
          c.req.valid('json').tier,
        );
        return c.body(null, 204);
      },
    )
    .put(
      '/user-pools/:poolId/deletion-protection',
      validate('param', poolParamSchema),
      validate('json', deletionProtectionSchema),
      async (c) => {
        await setDeletionProtection(
          context.cognito(),
          c.req.valid('param').poolId,
          c.req.valid('json').deletionProtection,
        );
        return c.body(null, 204);
      },
    )
    .get('/user-pools/:poolId/tags', validate('param', poolParamSchema), async (c) =>
      c.json({ tags: await listUserPoolTags(context.cognito(), c.req.valid('param').poolId) }),
    )
    .put(
      '/user-pools/:poolId/tags',
      validate('param', poolParamSchema),
      validate('json', tagsSchema),
      async (c) => {
        const { tags, loaded } = c.req.valid('json');
        await setUserPoolTags(context.cognito(), c.req.valid('param').poolId, tags, loaded);
        return c.body(null, 204);
      },
    )
    .get('/provisioned-limits/:category', validate('param', categoryParamSchema), async (c) =>
      c.json({
        limit: await getProvisionedLimit(context.cognito(), c.req.valid('param').category),
      }),
    );
}
