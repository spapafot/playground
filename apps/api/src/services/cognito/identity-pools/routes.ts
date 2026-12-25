import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { CognitoContext } from '../cognito-context.js';
import { userPoolIdSchema } from '../cognito-params.js';
import {
  deleteIdentities,
  getIdentity,
  listIdentities,
  MAX_IDENTITIES_PER_CALL,
} from './identities-service.js';
import { type SocialProviderKind, SOCIAL_PROVIDER_KINDS } from './identity-pool-model.js';
import {
  addProvider,
  createIdentityPool,
  deleteIdentityPool,
  deleteProvider,
  getIdentityPool,
  listIdentityPools,
  setAuthenticatedRole,
  setGuestAccess,
  setIdentityPoolTags,
  setProviderClaimMapping,
  setProviderRoleMapping,
  updateIdentityPool,
  updateProviderAppId,
} from './identity-pools-service.js';

const MAX_NAME_LENGTH = 128;
const MAX_ROLE_NAME_LENGTH = 64;
const MIN_ARN_LENGTH = 20;
const MAX_ARN_LENGTH = 2048;
const MAX_APP_ID_LENGTH = 128;
const MAX_CLAIM_LENGTH = 64;
const MAX_CLAIM_VALUE_LENGTH = 128;
const MAX_RULES = 25;
const MAX_CLAIM_MAPPINGS = 50;
const MAX_TAG_COUNT = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const MAX_NEXT_TOKEN_LENGTH = 65535;

/** "<region>:<uuid>", which identity pools and identities share. */
const IDENTITY_ID_PATTERN = /^[\w-]+:[0-9a-f-]+$/;
const MAX_IDENTITY_ID_LENGTH = 55;

const identityIdSchema = z
  .string()
  .max(MAX_IDENTITY_ID_LENGTH)
  .regex(IDENTITY_ID_PATTERN, 'Expected an ID such as us-east-1:1a2b3c4d-...');
const poolParam = z.object({ identityPoolId: identityIdSchema });
const providerParam = poolParam.extend({ providerKey: z.string().min(1) });
const identityParam = poolParam.extend({ identityId: identityIdSchema });

const nameSchema = z
  .string()
  .min(1)
  .max(MAX_NAME_LENGTH)
  .regex(/^[\w\s+=,.@-]+$/, 'Use letters, numbers, spaces and the characters + = , . @ - _');
const arnSchema = z.string().min(MIN_ARN_LENGTH).max(MAX_ARN_LENGTH);
const roleSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('existing'), roleArn: arnSchema }),
  z.object({
    mode: z.literal('new'),
    roleName: z
      .string()
      .min(1)
      .max(MAX_ROLE_NAME_LENGTH)
      .regex(/^[\w+=,.@-]+$/, 'Use letters, numbers and the characters + = , . @ - _'),
  }),
]);

const guestAccessSchema = z
  .object({
    active: z.boolean().optional(),
    role: roleSchema.optional(),
    loadedRoleArn: arnSchema.nullable().optional(),
  })
  .refine(({ active, role }) => active !== undefined || role !== undefined, {
    message: 'Send active or a role',
  });

const roleMappingSchema = z
  .object({
    type: z.enum(['Rules', 'Token']),
    ambiguousRoleResolution: z.enum(['AuthenticatedRole', 'Deny']),
    rules: z
      .array(
        z.object({
          claim: z.string().min(1).max(MAX_CLAIM_LENGTH),
          matchType: z.enum(['Equals', 'Contains', 'StartsWith', 'NotEqual']),
          value: z.string().min(1).max(MAX_CLAIM_VALUE_LENGTH),
          roleArn: arnSchema,
        }),
      )
      .max(MAX_RULES),
  })
  .refine((mapping) => mapping.type !== 'Rules' || mapping.rules.length > 0, {
    message: 'Add at least one rule',
  });

const claimMappingSchema = z.object({
  mode: z.enum(['inactive', 'default', 'custom']),
  tags: z
    .record(z.string().min(1).max(MAX_TAG_KEY_LENGTH), z.string().min(1).max(MAX_TAG_VALUE_LENGTH))
    .refine((tags) => Object.keys(tags).length <= MAX_CLAIM_MAPPINGS, {
      message: `Map at most ${MAX_CLAIM_MAPPINGS} claims`,
    }),
});

const appIdSchema = z.string().min(1).max(MAX_APP_ID_LENGTH);
const mappingFields = {
  roleMapping: roleMappingSchema.nullable().optional(),
  claimMapping: claimMappingSchema.optional(),
};
const providerSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('cognito'),
    userPoolId: userPoolIdSchema,
    clientId: z.string().min(1).max(MAX_APP_ID_LENGTH),
    ...mappingFields,
  }),
  z.object({
    kind: z.enum(SOCIAL_PROVIDER_KINDS as [SocialProviderKind, ...SocialProviderKind[]]),
    appId: appIdSchema,
    consumerSecret: z.string().min(1).optional(),
    ...mappingFields,
  }),
  z.object({ kind: z.enum(['oidc', 'saml']), arn: arnSchema, ...mappingFields }),
  z.object({
    kind: z.literal('developer'),
    developerProviderName: z
      .string()
      .min(1)
      .max(MAX_NAME_LENGTH)
      .regex(/^[\w._-]+$/, 'Use letters, numbers and the characters . _ -'),
  }),
]);

const tagsSchema = z
  .record(z.string().min(1).max(MAX_TAG_KEY_LENGTH), z.string().max(MAX_TAG_VALUE_LENGTH))
  .refine((tags) => Object.keys(tags).length <= MAX_TAG_COUNT, {
    message: `An identity pool can have at most ${MAX_TAG_COUNT} tags`,
  });

const createSchema = z.object({
  name: nameSchema,
  allowUnauthenticatedIdentities: z.boolean(),
  allowClassicFlow: z.boolean(),
  authenticatedRole: roleSchema.optional(),
  unauthenticatedRole: roleSchema.optional(),
  providers: z.array(providerSchema),
  tags: tagsSchema,
});

/** Identity pools with their providers, roles, tags and identities. */
export function createIdentityPoolRoutes(context: CognitoContext): Hono {
  const clients = () => ({ identity: context.cognitoIdentity(), iam: context.iam() });
  const poolPath = '/identity-pools/:identityPoolId';
  const providersPath = `${poolPath}/providers`;
  // The key of a provider can hold slashes and colons; the web encodes it
  const providerPath = `${providersPath}/:providerKey`;
  const identitiesPath = `${poolPath}/identities`;
  const pool = validate('param', poolParam);
  const provider = validate('param', providerParam);
  return new Hono()
    .get('/identity-pools', async (c) =>
      c.json({ identityPools: await listIdentityPools(context.cognitoIdentity()) }),
    )
    .post('/identity-pools', validate('json', createSchema), async (c) =>
      c.json({ identityPool: await createIdentityPool(clients(), c.req.valid('json')) }, 201),
    )
    .get(poolPath, pool, async (c) =>
      c.json({
        identityPool: await getIdentityPool(
          context.cognitoIdentity(),
          c.req.valid('param').identityPoolId,
        ),
      }),
    )
    .patch(
      poolPath,
      pool,
      validate(
        'json',
        z.object({ name: nameSchema.optional(), allowClassicFlow: z.boolean().optional() }),
      ),
      async (c) => {
        await updateIdentityPool(
          context.cognitoIdentity(),
          c.req.valid('param').identityPoolId,
          c.req.valid('json'),
        );
        return c.body(null, 204);
      },
    )
    .delete(poolPath, pool, async (c) => {
      await deleteIdentityPool(context.cognitoIdentity(), c.req.valid('param').identityPoolId);
      return c.body(null, 204);
    })
    .put(
      `${poolPath}/authenticated-access`,
      pool,
      validate('json', z.object({ role: roleSchema })),
      async (c) => {
        const { role } = c.req.valid('json');
        await setAuthenticatedRole(clients(), c.req.valid('param').identityPoolId, role);
        return c.body(null, 204);
      },
    )
    .put(`${poolPath}/guest-access`, pool, validate('json', guestAccessSchema), async (c) => {
      await setGuestAccess(clients(), c.req.valid('param').identityPoolId, c.req.valid('json'));
      return c.body(null, 204);
    })
    .put(
      `${poolPath}/tags`,
      pool,
      // loaded: the tags that the form was opened with
      validate(
        'json',
        z.object({ tags: tagsSchema, loaded: z.record(z.string(), z.string()).optional() }),
      ),
      async (c) => {
        const { tags, loaded } = c.req.valid('json');
        await setIdentityPoolTags(
          context.cognitoIdentity(),
          c.req.valid('param').identityPoolId,
          tags,
          loaded,
        );
        return c.body(null, 204);
      },
    )
    .post(providersPath, pool, validate('json', providerSchema), async (c) => {
      const key = await addProvider(
        context.cognitoIdentity(),
        c.req.valid('param').identityPoolId,
        c.req.valid('json'),
      );
      return c.json({ provider: { key } }, 201);
    })
    .patch(
      providerPath,
      provider,
      validate(
        'json',
        z.object({
          appId: appIdSchema.optional(),
          consumerSecret: z.string().min(1).optional(),
          loadedAppId: z.string().optional(),
        }),
      ),
      async (c) => {
        const { identityPoolId, providerKey } = c.req.valid('param');
        await updateProviderAppId(
          context.cognitoIdentity(),
          identityPoolId,
          providerKey,
          c.req.valid('json'),
        );
        return c.body(null, 204);
      },
    )
    .delete(providerPath, provider, async (c) => {
      const { identityPoolId, providerKey } = c.req.valid('param');
      await deleteProvider(context.cognitoIdentity(), identityPoolId, providerKey);
      return c.body(null, 204);
    })
    .put(
      `${providerPath}/role-mapping`,
      provider,
      // loaded: the mapping that the form was opened with
      validate(
        'json',
        z.object({ roleMapping: roleMappingSchema.nullable(), loaded: z.unknown().optional() }),
      ),
      async (c) => {
        const { identityPoolId, providerKey } = c.req.valid('param');
        const { roleMapping, loaded } = c.req.valid('json');
        await setProviderRoleMapping(
          context.cognitoIdentity(),
          identityPoolId,
          providerKey,
          roleMapping,
          loaded,
        );
        return c.body(null, 204);
      },
    )
    .put(
      `${providerPath}/claim-mapping`,
      provider,
      validate(
        'json',
        z.object({ claimMapping: claimMappingSchema, loaded: z.unknown().optional() }),
      ),
      async (c) => {
        const { identityPoolId, providerKey } = c.req.valid('param');
        const { claimMapping, loaded } = c.req.valid('json');
        await setProviderClaimMapping(
          context.cognitoIdentity(),
          identityPoolId,
          providerKey,
          claimMapping,
          loaded,
        );
        return c.body(null, 204);
      },
    )
    .get(
      identitiesPath,
      pool,
      validate(
        'query',
        z.object({ nextToken: z.string().min(1).max(MAX_NEXT_TOKEN_LENGTH).optional() }),
      ),
      async (c) =>
        c.json(
          await listIdentities(
            context.cognitoIdentity(),
            c.req.valid('param').identityPoolId,
            c.req.valid('query').nextToken,
          ),
        ),
    )
    .post(
      `${identitiesPath}/delete`,
      pool,
      validate(
        'json',
        z.object({ identityIds: z.array(identityIdSchema).min(1).max(MAX_IDENTITIES_PER_CALL) }),
      ),
      async (c) =>
        c.json({
          unprocessedIdentityIds: await deleteIdentities(
            context.cognitoIdentity(),
            c.req.valid('json').identityIds,
          ),
        }),
    )
    .get(`${identitiesPath}/:identityId`, validate('param', identityParam), async (c) => {
      const { identityPoolId, identityId } = c.req.valid('param');
      return c.json({
        identity: await getIdentity(context.cognitoIdentity(), identityPoolId, identityId),
      });
    });
}
