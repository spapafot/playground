import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { qualifierQuerySchema } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import { deployFunctionCode, getFunctionCode } from './code-service.js';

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

const deployCodeSchema = z.object({
  files: z
    .array(
      z.object({
        path: z
          .string()
          .min(1)
          .max(MAX_FILE_PATH_LENGTH)
          .refine(isSafeArchivePath, 'Use a relative path without empty or ".." segments'),
        content: z.string(),
      }),
    )
    .min(1)
    .max(MAX_CHANGED_FILES),
});

/** The deployment package of a function (/functions/:name/code). */
export function createCodeRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/functions/:name/code', validate('query', qualifierQuerySchema), async (c) => {
    const { qualifier } = c.req.valid('query');
    return c.json({ code: await getFunctionCode(context, c.req.param('name'), qualifier) });
  });

  routes.put('/functions/:name/code', validate('json', deployCodeSchema), async (c) => {
    const { files } = c.req.valid('json');
    return c.json({ function: await deployFunctionCode(context, c.req.param('name'), files) });
  });

  return routes;
}
