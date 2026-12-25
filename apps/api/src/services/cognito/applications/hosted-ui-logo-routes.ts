import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { CognitoContext } from '../cognito-context.js';
import { poolParamSchema } from '../cognito-params.js';
import {
  deleteHostedUiLogo,
  getHostedUiLogo,
  logoContentType,
  setHostedUiLogo,
} from './hosted-ui-logo-service.js';

/** 100 KB as base64, with room for Cognito's own message about a file that is a bit too large. */
const MAX_LOGO_BASE64_LENGTH = 200_000;

const logoSchema = z.object({
  image: z
    .base64()
    .min(1)
    .max(MAX_LOGO_BASE64_LENGTH, 'The image must be less than 100 KB')
    .refine((image) => logoContentType(Buffer.from(image, 'base64')) !== null, {
      message: 'Expected a PNG or JPEG image',
    }),
});

/** The logo of the classic hosted UI for every app client. */
export function createHostedUiLogoRoutes(context: CognitoContext): Hono {
  const path = '/user-pools/:poolId/managed-login/ui-customization/logo';
  const pool = validate('param', poolParamSchema);
  return new Hono()
    .get(path, pool, async (c) => {
      const image = await getHostedUiLogo(
        context.cognito(),
        { http: context.emulatorHttp(), endpoint: context.emulatorEndpoint },
        c.req.valid('param').poolId,
      );
      const contentType = image && logoContentType(image);
      if (!image || !contentType) return c.body(null, 404);
      return c.body(new Uint8Array(image), 200, {
        'Content-Type': contentType,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      });
    })
    .put(path, pool, validate('json', logoSchema), async (c) => {
      const image = Buffer.from(c.req.valid('json').image, 'base64');
      await setHostedUiLogo(context.cognito(), c.req.valid('param').poolId, image);
      return c.body(null, 204);
    })
    .delete(path, pool, async (c) => {
      await deleteHostedUiLogo(context.cognito(), c.req.valid('param').poolId);
      return c.body(null, 204);
    });
}
