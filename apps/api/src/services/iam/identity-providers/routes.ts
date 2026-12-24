import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { IamContext } from '../iam-context.js';
import { tagsBodySchema, tagsSchema } from '../iam-schemas.js';
import {
  addAudience,
  createOidcProvider,
  createSamlProvider,
  deleteIdentityProvider,
  getIdentityProvider,
  listIdentityProviders,
  removeAudience,
  replaceSamlMetadata,
  setIdentityProviderTags,
  setThumbprints,
  updateSamlEncryption,
} from './identity-providers-service.js';
import { PEM_MESSAGES, reencodedPemField, toPrivateKeyPem } from '../../shared/pem.js';

const MAX_SAML_NAME_LENGTH = 128;
const MIN_METADATA_LENGTH = 1000;
const MAX_METADATA_LENGTH = 10_000_000;
const MAX_URL_LENGTH = 255;
const MAX_AUDIENCE_LENGTH = 255;
const MAX_THUMBPRINTS = 5;
const MAX_PRIVATE_KEY_LENGTH = 16_384;
const PRIVATE_KEY_ID_LENGTH = 22;

const metadataDocument = z
  .string()
  .min(
    MIN_METADATA_LENGTH,
    `The metadata document must hold at least ${MIN_METADATA_LENGTH} characters`,
  )
  .max(MAX_METADATA_LENGTH);
const audience = z.string().min(1).max(MAX_AUDIENCE_LENGTH);
const thumbprints = z
  .array(z.string().regex(/^[0-9a-fA-F]{40}$/, 'A thumbprint is 40 hexadecimal characters'))
  .max(MAX_THUMBPRINTS);

const createSamlSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(MAX_SAML_NAME_LENGTH)
    .regex(/^[\w.-]+$/, "Use alphanumeric and '._-' characters"),
  metadataDocument,
  tags: tagsSchema.optional(),
});

const createOidcSchema = z.object({
  url: z.string().max(MAX_URL_LENGTH).startsWith('https://', 'The URL must begin with https://'),
  audiences: z.array(audience).min(1),
  thumbprints: thumbprints.optional(),
  tags: tagsSchema.optional(),
});

const samlEncryptionSchema = z.object({
  assertionEncryptionMode: z.enum(['Required', 'Allowed']).optional(),
  addPrivateKey: reencodedPemField(
    toPrivateKeyPem,
    PEM_MESSAGES.privateKey,
    MAX_PRIVATE_KEY_LENGTH,
  ).optional(),
  removePrivateKey: z.string().length(PRIVATE_KEY_ID_LENGTH).optional(),
});

const thumbprintsSchema = z.object({
  thumbprints: thumbprints.min(1),
  /** The list that the dialog was opened with: only the difference is saved. */
  loaded: z.array(z.string()).optional(),
});

/** Provider ARNs hold "/" and ":", so the web encodes them into one path segment. */
export function createIdentityProviderRoutes(context: IamContext): Hono {
  return new Hono()
    .get('/identity-providers', async (c) =>
      c.json({ identityProviders: await listIdentityProviders(context) }),
    )
    .post('/identity-providers/saml', validate('json', createSamlSchema), async (c) =>
      c.json({ arn: await createSamlProvider(context, c.req.valid('json')) }, 201),
    )
    .post('/identity-providers/oidc', validate('json', createOidcSchema), async (c) =>
      c.json({ arn: await createOidcProvider(context, c.req.valid('json')) }, 201),
    )
    .get('/identity-providers/:arn', async (c) =>
      c.json({ identityProvider: await getIdentityProvider(context, c.req.param('arn')) }),
    )
    .delete('/identity-providers/:arn', async (c) => {
      await deleteIdentityProvider(context, c.req.param('arn'));
      return c.body(null, 204);
    })
    .put('/identity-providers/:arn/tags', validate('json', tagsBodySchema), async (c) => {
      await setIdentityProviderTags(context, c.req.param('arn'), c.req.valid('json'));
      return c.body(null, 204);
    })
    .put(
      '/identity-providers/:arn/metadata',
      validate('json', z.object({ metadataDocument })),
      async (c) => {
        await replaceSamlMetadata(
          context,
          c.req.param('arn'),
          c.req.valid('json').metadataDocument,
        );
        return c.body(null, 204);
      },
    )
    .patch(
      '/identity-providers/:arn/encryption',
      validate('json', samlEncryptionSchema),
      async (c) => {
        await updateSamlEncryption(context, c.req.param('arn'), c.req.valid('json'));
        return c.body(null, 204);
      },
    )
    .post(
      '/identity-providers/:arn/audiences',
      validate('json', z.object({ audience })),
      async (c) => {
        await addAudience(context, c.req.param('arn'), c.req.valid('json').audience);
        return c.body(null, 204);
      },
    )
    .delete('/identity-providers/:arn/audiences/:audience', async (c) => {
      await removeAudience(context, c.req.param('arn'), c.req.param('audience'));
      return c.body(null, 204);
    })
    .put('/identity-providers/:arn/thumbprints', validate('json', thumbprintsSchema), async (c) => {
      const { thumbprints: edited, loaded } = c.req.valid('json');
      await setThumbprints(context, c.req.param('arn'), edited, loaded);
      return c.body(null, 204);
    });
}
