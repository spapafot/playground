import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { CognitoContext } from '../cognito-context.js';
import { appClientIdSchema, poolParamSchema } from '../cognito-params.js';
import { assignAppClients, unassignAppClient } from './style-assignments-service.js';
import {
  deleteStyleAsset,
  getStyle,
  renameStyle,
  resetStyle,
  setStyleAsset,
  type StyleSettings,
  updateStyleSettings,
} from './style-editor-service.js';

const UUID_PATTERN = /^[0-9a-fA-F-]{36}$/;
/** Cognito takes images of up to 1,000,000 bytes; base64 adds a third. */
const MAX_IMAGE_BASE64_LENGTH = 1_333_336;

const MAX_RESOURCE_ID_LENGTH = 40;

const MAX_STYLE_NAME_LENGTH = 128;
/** Also refuses a name of blanks only. */
const STYLE_NAME_PATTERN = /^(?=.*\S)[\w\s+=,.@-]+$/;

const ASSET_CATEGORIES = [
  'FAVICON_ICO',
  'FAVICON_SVG',
  'EMAIL_GRAPHIC',
  'SMS_GRAPHIC',
  'AUTH_APP_GRAPHIC',
  'PASSWORD_GRAPHIC',
  'PASSKEY_GRAPHIC',
  'PAGE_HEADER_LOGO',
  'PAGE_HEADER_BACKGROUND',
  'PAGE_FOOTER_LOGO',
  'PAGE_FOOTER_BACKGROUND',
  'PAGE_BACKGROUND',
  'FORM_BACKGROUND',
  'FORM_LOGO',
  'IDP_BUTTON_ICON',
] as const;

const styleParamSchema = poolParamSchema.extend({
  styleId: z.string().regex(UUID_PATTERN, 'Expected a style ID'),
});
const styleClientParamSchema = styleParamSchema.extend({ clientId: appClientIdSchema });
const assetParamSchema = styleParamSchema.extend({
  category: z.enum(ASSET_CATEGORIES),
  colorMode: z.enum(['LIGHT', 'DARK', 'DYNAMIC']),
});

const assetQuerySchema = z.object({
  resourceId: z.string().min(1).max(MAX_RESOURCE_ID_LENGTH).optional(),
});

// The settings that a style takes are Cognito's own document, which grows with new page elements
const settingsSchema = z.object({
  settings: z
    .record(z.string(), z.json())
    .refine((settings) => Object.keys(settings).length > 0, { message: 'Send a setting' }),
});

const nameSchema = z.object({
  name: z
    .string()
    .max(MAX_STYLE_NAME_LENGTH)
    .regex(STYLE_NAME_PATTERN, 'Use letters, numbers, spaces and + = , . @ - _'),
});

const assignSchema = z.object({ clientIds: z.array(appClientIdSchema).min(1) });

const assetSchema = z.object({
  extension: z.enum(['ICO', 'JPEG', 'PNG', 'SVG', 'WEBP']),
  image: z.base64().min(1).max(MAX_IMAGE_BASE64_LENGTH, 'The image must be 1 MB or smaller'),
});

/** The name, app clients, settings and images of one managed login style. */
export function createStyleEditorRoutes(context: CognitoContext): Hono {
  const stylePath = '/user-pools/:poolId/managed-login/styles/:styleId';
  const assetPath = `${stylePath}/assets/:category/:colorMode`;
  const styleParams = validate('param', styleParamSchema);
  const assetParams = validate('param', assetParamSchema);
  const assetQuery = validate('query', assetQuerySchema);
  return new Hono()
    .get(stylePath, styleParams, async (c) => {
      const { poolId, styleId } = c.req.valid('param');
      return c.json({ style: await getStyle(context.cognito(), poolId, styleId) });
    })
    .patch(stylePath, styleParams, validate('json', settingsSchema), async (c) => {
      const { poolId, styleId } = c.req.valid('param');
      const settings = c.req.valid('json').settings as StyleSettings;
      await updateStyleSettings(context.cognito(), poolId, styleId, settings);
      return c.body(null, 204);
    })
    .post(`${stylePath}/reset`, styleParams, async (c) => {
      const { poolId, styleId } = c.req.valid('param');
      await resetStyle(context.cognito(), poolId, styleId);
      return c.body(null, 204);
    })
    .put(`${stylePath}/name`, styleParams, validate('json', nameSchema), async (c) => {
      const { poolId, styleId } = c.req.valid('param');
      await renameStyle(context.cognito(), poolId, styleId, c.req.valid('json').name);
      return c.body(null, 204);
    })
    .post(`${stylePath}/app-clients`, styleParams, validate('json', assignSchema), async (c) => {
      const { poolId, styleId } = c.req.valid('param');
      await assignAppClients(context.cognito(), poolId, styleId, c.req.valid('json').clientIds);
      return c.body(null, 204);
    })
    .delete(
      `${stylePath}/app-clients/:clientId`,
      validate('param', styleClientParamSchema),
      async (c) => {
        const { poolId, styleId, clientId } = c.req.valid('param');
        await unassignAppClient(context.cognito(), poolId, styleId, clientId);
        return c.body(null, 204);
      },
    )
    .put(assetPath, assetParams, assetQuery, validate('json', assetSchema), async (c) => {
      const { poolId, styleId, category, colorMode } = c.req.valid('param');
      const { extension, image } = c.req.valid('json');
      await setStyleAsset(context.cognito(), poolId, styleId, {
        category,
        colorMode,
        resourceId: c.req.valid('query').resourceId,
        extension,
        image: Buffer.from(image, 'base64'),
      });
      return c.body(null, 204);
    })
    .delete(assetPath, assetParams, assetQuery, async (c) => {
      const { poolId, styleId, category, colorMode } = c.req.valid('param');
      await deleteStyleAsset(context.cognito(), poolId, styleId, {
        category,
        colorMode,
        resourceId: c.req.valid('query').resourceId,
      });
      return c.body(null, 204);
    });
}
