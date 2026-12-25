import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { CognitoContext } from '../cognito-context.js';
import { poolParamSchema } from '../cognito-params.js';
import {
  createResourceServer,
  deleteResourceServer,
  getResourceServer,
  listResourceServers,
  updateResourceServer,
} from './resource-servers-service.js';

const MAX_LENGTH = 256;
const MAX_SCOPES = 100;

// Cognito's own patterns: identifiers and scope names are printable ASCII without '"' and '\';
// scope names also leave out '/', which joins them to the identifier
const IDENTIFIER_PATTERN = /^[\x21\x23-\x5B\x5D-\x7E]+$/;
const SCOPE_NAME_PATTERN = /^[\x21\x23-\x2E\x30-\x5B\x5D-\x7E]+$/;
const NAME_PATTERN = /^[\w\s+=,.@-]+$/;

const identifierSchema = z
  .string()
  .min(1)
  .max(MAX_LENGTH)
  .regex(IDENTIFIER_PATTERN, 'Use printable characters without spaces, quotes or backslashes');

const serverParamSchema = poolParamSchema.extend({ identifier: identifierSchema });

const serverSettingsSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(MAX_LENGTH)
    .regex(NAME_PATTERN, 'Use letters, numbers, spaces and + = , . @ -'),
  scopes: z
    .array(
      z.object({
        scopeName: z
          .string()
          .min(1)
          .max(MAX_LENGTH)
          .regex(SCOPE_NAME_PATTERN, 'Use printable characters without spaces, quotes or slashes'),
        scopeDescription: z.string().min(1).max(MAX_LENGTH),
      }),
    )
    .max(MAX_SCOPES),
});

const createServerSchema = serverSettingsSchema.extend({ identifier: identifierSchema });

const updateServerSchema = serverSettingsSchema.partial().extend({
  // The scopes that the form was opened with
  loadedScopes: z
    .array(z.object({ scopeName: z.string(), scopeDescription: z.string() }))
    .optional(),
});

/** Resource servers. Identifiers are often URLs, so the web encodes them in the path. */
export function createResourceServerRoutes(context: CognitoContext): Hono {
  const serversPath = '/user-pools/:poolId/resource-servers';
  const serverPath = `${serversPath}/:identifier`;
  return new Hono()
    .get(serversPath, validate('param', poolParamSchema), async (c) => {
      const { poolId } = c.req.valid('param');
      return c.json({ resourceServers: await listResourceServers(context.cognito(), poolId) });
    })
    .post(
      serversPath,
      validate('param', poolParamSchema),
      validate('json', createServerSchema),
      async (c) => {
        const { poolId } = c.req.valid('param');
        const resourceServer = await createResourceServer(
          context.cognito(),
          poolId,
          c.req.valid('json'),
        );
        return c.json({ resourceServer }, 201);
      },
    )
    .get(serverPath, validate('param', serverParamSchema), async (c) => {
      const { poolId, identifier } = c.req.valid('param');
      return c.json({
        resourceServer: await getResourceServer(context.cognito(), poolId, identifier),
      });
    })
    .put(
      serverPath,
      validate('param', serverParamSchema),
      validate('json', updateServerSchema),
      async (c) => {
        const { poolId, identifier } = c.req.valid('param');
        const resourceServer = await updateResourceServer(
          context.cognito(),
          poolId,
          identifier,
          c.req.valid('json'),
        );
        return c.json({ resourceServer });
      },
    )
    .delete(serverPath, validate('param', serverParamSchema), async (c) => {
      const { poolId, identifier } = c.req.valid('param');
      await deleteResourceServer(context.cognito(), poolId, identifier);
      return c.body(null, 204);
    });
}
