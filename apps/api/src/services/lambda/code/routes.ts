import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { functionSettingsSchema } from '../functions/function-settings.js';
import { arnSchema, qualifierQuerySchema } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  deployFunctionCode,
  downloadFunctionArchive,
  getFunctionCode,
  MAX_DOWNLOAD_BYTES,
  updateArchitecture,
  updateFunctionPackage,
} from './code-service.js';
import { packageSourceSchema } from './package-source.js';
import { getRuntimeManagement, setRuntimeManagement } from './runtime-management-service.js';
import { zipResponse } from './zip-response.js';

const MAX_FILE_PATH_LENGTH = 512;
const MAX_CHANGED_FILES = 500;

function isSafeArchivePath(path: string): boolean {
  const segments = path.split('/');
  return (
    !path.startsWith('/') &&
    !path.includes('\\') &&
    !segments.some((part) => part === '..' || part === '')
  );
}

const pathSchema = z
  .string()
  .min(1)
  .max(MAX_FILE_PATH_LENGTH)
  .refine(isSafeArchivePath, 'Use a relative path without empty or ".." segments');

const deployCodeSchema = z
  .object({
    files: z
      .array(z.object({ path: pathSchema, content: z.string() }))
      .max(MAX_CHANGED_FILES)
      .default([]),
    renamedPaths: z
      .array(z.object({ from: z.string().min(1), to: pathSchema }))
      .max(MAX_CHANGED_FILES)
      .default([]),
    deletedPaths: z.array(z.string().min(1)).max(MAX_CHANGED_FILES).default([]),
    /** The package that the editor was opened with. */
    loaded: z.object({ codeSha256: z.string() }).optional(),
  })
  .refine(
    ({ files, renamedPaths, deletedPaths }) =>
      files.length + renamedPaths.length + deletedPaths.length > 0,
    'Send at least one change',
  );

/** A runtime and handler that were edited together with the architecture. */
const architectureSchema = functionSettingsSchema
  .pick({ runtime: true, handler: true })
  .extend({ architecture: z.enum(['x86_64', 'arm64']) });

const runtimeManagementSchema = z.discriminatedUnion('updateRuntimeOn', [
  z.object({ updateRuntimeOn: z.enum(['Auto', 'FunctionUpdate']) }),
  z.object({ updateRuntimeOn: z.literal('Manual'), runtimeVersionArn: arnSchema }),
]);

/** The deployment package of a function and the runtime that runs it (/functions/:name/...). */
export function createCodeRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/functions/:name/code', validate('query', qualifierQuerySchema), async (c) => {
    const { qualifier } = c.req.valid('query');
    return c.json({ code: await getFunctionCode(context, c.req.param('name'), qualifier) });
  });

  routes.put('/functions/:name/code', validate('json', deployCodeSchema), async (c) =>
    c.json({
      function: await deployFunctionCode(context, c.req.param('name'), c.req.valid('json')),
    }),
  );

  routes.get('/functions/:name/package', validate('query', qualifierQuerySchema), async (c) => {
    const { qualifier } = c.req.valid('query');
    const functionName = c.req.param('name');
    const archive = await downloadFunctionArchive(
      context,
      functionName,
      qualifier,
      MAX_DOWNLOAD_BYTES,
    );
    return zipResponse(archive, qualifier ? `${functionName}-${qualifier}` : functionName);
  });

  routes.put('/functions/:name/package', validate('json', packageSourceSchema), async (c) =>
    c.json({
      function: await updateFunctionPackage(context, c.req.param('name'), c.req.valid('json')),
    }),
  );

  routes.put('/functions/:name/architecture', validate('json', architectureSchema), async (c) =>
    c.json({
      function: await updateArchitecture(context, c.req.param('name'), c.req.valid('json')),
    }),
  );

  routes.get(
    '/functions/:name/runtime-management',
    validate('query', qualifierQuerySchema),
    async (c) =>
      c.json({
        runtimeManagement: await getRuntimeManagement(
          context,
          c.req.param('name'),
          c.req.valid('query').qualifier,
        ),
      }),
  );

  routes.put(
    '/functions/:name/runtime-management',
    validate('json', runtimeManagementSchema),
    async (c) =>
      c.json({
        runtimeManagement: await setRuntimeManagement(
          context,
          c.req.param('name'),
          c.req.valid('json'),
        ),
      }),
  );

  return routes;
}
