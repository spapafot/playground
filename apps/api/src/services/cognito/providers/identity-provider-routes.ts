import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { CognitoContext } from '../cognito-context.js';
import { poolParamSchema } from '../cognito-params.js';
import {
  createIdentityProvider,
  deleteIdentityProvider,
  getIdentityProvider,
  getSigningCertificate,
  listIdentityProviders,
  updateIdentityProvider,
} from './identity-providers-service.js';

const MAX_DETAIL_LENGTH = 2048;
const MAX_PRIVATE_KEY_LENGTH = 8192;
// A sanity bound: SAML metadata documents with many certificates run to tens of kilobytes
const MAX_METADATA_LENGTH = 1_048_576;
const MAX_PROVIDER_NAME_LENGTH = 32;
const MAX_IDENTIFIERS = 50;
const MAX_IDENTIFIER_LENGTH = 40;
const MAX_MAPPING_KEY_LENGTH = 32;
const MAX_MAPPING_VALUE_LENGTH = 131;
const MAX_MAPPINGS = 100;

// Cognito's pattern is [^_\p{Z}][\p{L}\p{M}\p{S}\p{N}\p{P}][^_\p{Z}]+ (3 or more characters);
// this is the same rule without its odd corners: no spaces, underscores or control characters
const PROVIDER_NAME_PATTERN = /^[^\s\p{Z}\p{C}_]{3,32}$/u;
const IDENTIFIER_PATTERN = /^[\w\s+=.@-]+$/;
const HTTPS_URL_PATTERN = /^https:\/\/\S+$/;

const detailValue = z.string().trim().min(1).max(MAX_DETAIL_LENGTH);
const httpsUrl = z
  .string()
  .trim()
  .max(MAX_DETAIL_LENGTH)
  .regex(HTTPS_URL_PATTERN, 'Enter a URL that starts with https://');

const socialDetailsSchema = z.strictObject({
  client_id: detailValue,
  client_secret: detailValue,
  authorize_scopes: detailValue,
});

const appleDetailsSchema = z.strictObject({
  client_id: detailValue,
  team_id: detailValue,
  key_id: detailValue,
  private_key: z.string().trim().min(1).max(MAX_PRIVATE_KEY_LENGTH),
  authorize_scopes: detailValue,
});

// The endpoints are optional: without them Cognito discovers them from the issuer (the emulator
// stores the issuer and makes no discovery request)
const oidcDetailsSchema = z.strictObject({
  client_id: detailValue,
  client_secret: detailValue,
  authorize_scopes: detailValue,
  attributes_request_method: z.enum(['GET', 'POST']),
  oidc_issuer: httpsUrl,
  authorize_url: httpsUrl.optional(),
  token_url: httpsUrl.optional(),
  attributes_url: httpsUrl.optional(),
  jwks_uri: httpsUrl.optional(),
});

const samlDetailsSchema = z.union([
  z.strictObject({ MetadataFile: z.string().trim().min(1).max(MAX_METADATA_LENGTH) }),
  z.strictObject({ MetadataURL: httpsUrl }),
]);

const providerNameSchema = z
  .string()
  .max(MAX_PROVIDER_NAME_LENGTH)
  .regex(PROVIDER_NAME_PATTERN, 'Use 3-32 characters without spaces or underscores');

const attributeMappingSchema = z
  .record(
    z.string().min(1).max(MAX_MAPPING_KEY_LENGTH),
    z.string().min(1).max(MAX_MAPPING_VALUE_LENGTH),
  )
  .refine((mapping) => Object.keys(mapping).length <= MAX_MAPPINGS, {
    message: `Map at most ${MAX_MAPPINGS} attributes`,
  });
const idpIdentifiersSchema = z
  .array(
    z
      .string()
      .trim()
      .min(1)
      .max(MAX_IDENTIFIER_LENGTH)
      .regex(IDENTIFIER_PATTERN, 'Use letters, numbers, spaces and + = . @ -'),
  )
  .max(MAX_IDENTIFIERS);
const commonFields = {
  attributeMapping: attributeMappingSchema,
  idpIdentifiers: idpIdentifiersSchema,
};

const googleSchema = z.object({
  providerType: z.literal('Google'),
  providerDetails: socialDetailsSchema,
  ...commonFields,
});
const facebookSchema = z.object({
  providerType: z.literal('Facebook'),
  providerDetails: socialDetailsSchema,
  ...commonFields,
});
const amazonSchema = z.object({
  providerType: z.literal('LoginWithAmazon'),
  providerDetails: socialDetailsSchema,
  ...commonFields,
});
const appleSchema = z.object({
  providerType: z.literal('SignInWithApple'),
  providerDetails: appleDetailsSchema,
  ...commonFields,
});
const oidcSchema = z.object({
  providerType: z.literal('OIDC'),
  providerDetails: oidcDetailsSchema,
  ...commonFields,
});
const samlSchema = z.object({
  providerType: z.literal('SAML'),
  providerDetails: samlDetailsSchema,
  ...commonFields,
});

const commonChanges = {
  attributeMapping: attributeMappingSchema.optional(),
  idpIdentifiers: idpIdentifiersSchema.optional(),
  // What the form was opened with, as the provider's GET route answers it
  loaded: z
    .object({
      providerDetails: z.record(z.string(), z.string()).optional(),
      attributeMapping: z.record(z.string(), z.string()).optional(),
      idpIdentifiers: z.array(z.string()).optional(),
    })
    .optional(),
};
const socialChanges = {
  providerDetails: socialDetailsSchema.partial().optional(),
  ...commonChanges,
};
const removableUrl = httpsUrl.nullish();

// Only the changed details; null removes one
const updateProviderSchema = z.discriminatedUnion('providerType', [
  z.object({ providerType: z.literal('Google'), ...socialChanges }),
  z.object({ providerType: z.literal('Facebook'), ...socialChanges }),
  z.object({ providerType: z.literal('LoginWithAmazon'), ...socialChanges }),
  z.object({
    providerType: z.literal('SignInWithApple'),
    providerDetails: appleDetailsSchema.partial().optional(),
    ...commonChanges,
  }),
  z.object({
    providerType: z.literal('OIDC'),
    providerDetails: oidcDetailsSchema
      .partial()
      .extend({
        authorize_url: removableUrl,
        token_url: removableUrl,
        attributes_url: removableUrl,
        jwks_uri: removableUrl,
      })
      .optional(),
    ...commonChanges,
  }),
  z.object({
    providerType: z.literal('SAML'),
    providerDetails: samlDetailsSchema.optional(),
    ...commonChanges,
  }),
]);

// Social providers are named after their type; SAML and OIDC providers take a name
const createProviderSchema = z.discriminatedUnion('providerType', [
  googleSchema.extend({ providerName: z.literal('Google') }),
  facebookSchema.extend({ providerName: z.literal('Facebook') }),
  amazonSchema.extend({ providerName: z.literal('LoginWithAmazon') }),
  appleSchema.extend({ providerName: z.literal('SignInWithApple') }),
  oidcSchema.extend({ providerName: providerNameSchema }),
  samlSchema.extend({ providerName: providerNameSchema }),
]);

const providerParamSchema = poolParamSchema.extend({
  providerName: z.string().min(1).max(MAX_PROVIDER_NAME_LENGTH),
});

/** Social and custom identity providers, and the pool's SAML signing certificate. */
export function createIdentityProviderRoutes(context: CognitoContext): Hono {
  const providersPath = '/user-pools/:poolId/identity-providers';
  // Names can hold a slash ("my/oidc"), so the web encodes them as one path segment
  const providerPath = `${providersPath}/:providerName`;
  return new Hono()
    .get(providersPath, validate('param', poolParamSchema), async (c) => {
      const { poolId } = c.req.valid('param');
      return c.json({ identityProviders: await listIdentityProviders(context.cognito(), poolId) });
    })
    .post(
      providersPath,
      validate('param', poolParamSchema),
      validate('json', createProviderSchema),
      async (c) => {
        const { poolId } = c.req.valid('param');
        const identityProvider = await createIdentityProvider(
          context.cognito(),
          poolId,
          c.req.valid('json'),
        );
        return c.json({ identityProvider }, 201);
      },
    )
    .get(providerPath, validate('param', providerParamSchema), async (c) => {
      const { poolId, providerName } = c.req.valid('param');
      return c.json({
        identityProvider: await getIdentityProvider(context.cognito(), poolId, providerName),
      });
    })
    .put(
      providerPath,
      validate('param', providerParamSchema),
      validate('json', updateProviderSchema),
      async (c) => {
        const { poolId, providerName } = c.req.valid('param');
        const identityProvider = await updateIdentityProvider(
          context.cognito(),
          poolId,
          providerName,
          c.req.valid('json'),
        );
        return c.json({ identityProvider });
      },
    )
    .delete(providerPath, validate('param', providerParamSchema), async (c) => {
      const { poolId, providerName } = c.req.valid('param');
      await deleteIdentityProvider(context.cognito(), poolId, providerName);
      return c.body(null, 204);
    })
    .get(
      '/user-pools/:poolId/signing-certificate',
      validate('param', poolParamSchema),
      async (c) => {
        const { poolId } = c.req.valid('param');
        return c.json({ certificate: await getSigningCertificate(context.cognito(), poolId) });
      },
    );
}
