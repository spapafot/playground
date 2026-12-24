import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { arnSchema, MAX_DESCRIPTION_LENGTH, tagsSchema } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  createCodeSigningConfig,
  deleteCodeSigningConfig,
  getCodeSigningConfig,
  getFunctionCodeSigningConfig,
  listCodeSigningConfigs,
  setFunctionCodeSigningConfig,
  updateCodeSigningConfig,
} from './code-signing-service.js';

const MAX_SIGNING_PROFILES = 20;
const PROFILE_VERSION_PATTERN =
  /^arn:aws[\w-]*:signer:[a-z0-9-]+:\d{12}:\/signing-profiles\/\w{2,64}\/\w{10}$/;

const configSchema = z.object({
  description: z.string().max(MAX_DESCRIPTION_LENGTH).default(''),
  signingProfileVersionArns: z
    .array(z.string().regex(PROFILE_VERSION_PATTERN, 'Enter the ARN of a signing profile version'))
    .min(1)
    .max(MAX_SIGNING_PROFILES),
  untrustedArtifactPolicy: z.enum(['Warn', 'Enforce']),
});
const createConfigSchema = configSchema.extend({ tags: tagsSchema.default({}) });
/** Only what changes, with the list of profiles as the form opened with it. */
const updateConfigSchema = z.object({
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  signingProfileVersionArns: configSchema.shape.signingProfileVersionArns.optional(),
  untrustedArtifactPolicy: configSchema.shape.untrustedArtifactPolicy.optional(),
  loaded: z.object({ signingProfileVersionArns: z.array(z.string()) }).optional(),
});
const functionConfigSchema = z.object({ codeSigningConfigArn: arnSchema.nullable() });

/** Code signing configurations and the one a function uses. */
export function createCodeSigningRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/code-signing-configs', async (c) =>
    c.json({ codeSigningConfigs: await listCodeSigningConfigs(context) }),
  );

  routes.post('/code-signing-configs', validate('json', createConfigSchema), async (c) =>
    c.json({ codeSigningConfig: await createCodeSigningConfig(context, c.req.valid('json')) }, 201),
  );

  routes.get('/code-signing-configs/:arn', async (c) =>
    c.json({ codeSigningConfig: await getCodeSigningConfig(context, c.req.param('arn')) }),
  );

  routes.put('/code-signing-configs/:arn', validate('json', updateConfigSchema), async (c) =>
    c.json({
      codeSigningConfig: await updateCodeSigningConfig(
        context,
        c.req.param('arn'),
        c.req.valid('json'),
      ),
    }),
  );

  routes.delete('/code-signing-configs/:arn', async (c) => {
    await deleteCodeSigningConfig(context, c.req.param('arn'));
    return c.body(null, 204);
  });

  routes.get('/functions/:name/code-signing-config', async (c) =>
    c.json({
      codeSigningConfig: await getFunctionCodeSigningConfig(context, c.req.param('name')),
    }),
  );

  routes.put(
    '/functions/:name/code-signing-config',
    validate('json', functionConfigSchema),
    async (c) => {
      const { codeSigningConfigArn } = c.req.valid('json');
      await setFunctionCodeSigningConfig(context, c.req.param('name'), codeSigningConfigArn);
      return c.body(null, 204);
    },
  );

  return routes;
}
