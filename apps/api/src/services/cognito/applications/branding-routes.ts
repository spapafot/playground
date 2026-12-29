import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { CognitoContext } from '../cognito-context.js';
import { poolParamSchema } from '../cognito-params.js';
import {
  createPoolDomain,
  createStyle,
  createTerms,
  deletePoolDomain,
  deleteStyle,
  deleteTerms,
  getPoolDomain,
  getUiCustomization,
  listTerms,
  setUiCustomization,
  updateIssuer,
  updatePoolDomain,
} from './branding-service.js';
import { listStyles } from './style-assignments-service.js';

/** The emulator's (and Cognito's) rule for a prefix domain. */
export const DOMAIN_PREFIX_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const MAX_CLIENT_ID_LENGTH = 128;
const MAX_LINK_LENGTH = 1024;
const MAX_CSS_LENGTH = 131072;
const UUID_PATTERN = /^[0-9a-fA-F-]{36}$/;

const managedLoginVersionSchema = z.union([z.literal(1), z.literal(2)]);
const clientIdSchema = z
  .string()
  .min(1)
  .max(MAX_CLIENT_ID_LENGTH)
  .regex(/^[\w+]+$/, 'Expected an app client ID');

const createDomainSchema = z.object({
  prefix: z
    .string()
    .regex(
      DOMAIN_PREFIX_PATTERN,
      'Use lowercase letters, numbers and hyphens, without a hyphen at the start or end',
    ),
  managedLoginVersion: managedLoginVersionSchema,
});

const styleParamSchema = poolParamSchema.extend({
  styleId: z.string().regex(UUID_PATTERN, 'Expected a style ID'),
});
const termsParamSchema = poolParamSchema.extend({
  termsId: z.string().regex(UUID_PATTERN, 'Expected a terms document ID'),
});

const createTermsSchema = z.object({
  clientId: clientIdSchema,
  termsName: z.enum(['terms-of-use', 'privacy-policy']),
  link: z.string().min(1).max(MAX_LINK_LENGTH),
});

/** The pool's domain and issuer, managed login styles, terms documents and the classic CSS. */
export function createBrandingRoutes(context: CognitoContext): Hono {
  const poolPath = '/user-pools/:poolId';
  const domainPath = `${poolPath}/domain`;
  const stylesPath = `${poolPath}/managed-login/styles`;
  const termsPath = `${poolPath}/managed-login/terms`;
  const uiCustomizationPath = `${poolPath}/managed-login/ui-customization`;
  const pool = validate('param', poolParamSchema);
  return new Hono()
    .get(domainPath, pool, async (c) =>
      c.json({ domain: await getPoolDomain(context.cognito(), c.req.valid('param').poolId) }),
    )
    .post(domainPath, pool, validate('json', createDomainSchema), async (c) => {
      const { poolId } = c.req.valid('param');
      const domain = await createPoolDomain(context.cognito(), poolId, c.req.valid('json'));
      return c.json({ domain }, 201);
    })
    .patch(
      domainPath,
      pool,
      validate('json', z.object({ managedLoginVersion: managedLoginVersionSchema })),
      async (c) => {
        const { poolId } = c.req.valid('param');
        const { managedLoginVersion } = c.req.valid('json');
        return c.json({
          domain: await updatePoolDomain(context.cognito(), poolId, managedLoginVersion),
        });
      },
    )
    .delete(domainPath, pool, async (c) => {
      await deletePoolDomain(context.cognito(), c.req.valid('param').poolId);
      return c.body(null, 204);
    })
    .put(
      `${poolPath}/issuer`,
      pool,
      validate('json', z.object({ issuerType: z.enum(['ORIGINAL', 'UPDATED']) })),
      async (c) => {
        await updateIssuer(
          context.cognito(),
          c.req.valid('param').poolId,
          c.req.valid('json').issuerType,
        );
        return c.body(null, 204);
      },
    )
    .get(stylesPath, pool, async (c) =>
      c.json({ styles: await listStyles(context.cognito(), c.req.valid('param').poolId) }),
    )
    .post(stylesPath, pool, validate('json', z.object({ clientId: clientIdSchema })), async (c) => {
      const { poolId } = c.req.valid('param');
      const style = await createStyle(context.cognito(), poolId, c.req.valid('json').clientId);
      return c.json({ style }, 201);
    })
    .delete(`${stylesPath}/:styleId`, validate('param', styleParamSchema), async (c) => {
      const { poolId, styleId } = c.req.valid('param');
      await deleteStyle(context.cognito(), poolId, styleId);
      return c.body(null, 204);
    })
    .get(termsPath, pool, async (c) =>
      c.json({ termsDocuments: await listTerms(context.cognito(), c.req.valid('param').poolId) }),
    )
    .post(termsPath, pool, validate('json', createTermsSchema), async (c) => {
      const { poolId } = c.req.valid('param');
      const termsDocument = await createTerms(context.cognito(), poolId, c.req.valid('json'));
      return c.json({ termsDocument }, 201);
    })
    .delete(`${termsPath}/:termsId`, validate('param', termsParamSchema), async (c) => {
      const { poolId, termsId } = c.req.valid('param');
      await deleteTerms(context.cognito(), poolId, termsId);
      return c.body(null, 204);
    })
    .get(uiCustomizationPath, pool, async (c) =>
      c.json({
        uiCustomization: await getUiCustomization(context.cognito(), c.req.valid('param').poolId),
      }),
    )
    .put(
      uiCustomizationPath,
      pool,
      validate(
        'json',
        z.object({ css: z.string().max(MAX_CSS_LENGTH), loaded: z.string().optional() }),
      ),
      async (c) => {
        const { poolId } = c.req.valid('param');
        const { css, loaded } = c.req.valid('json');
        return c.json({
          uiCustomization: await setUiCustomization(context.cognito(), poolId, css, loaded),
        });
      },
    );
}
